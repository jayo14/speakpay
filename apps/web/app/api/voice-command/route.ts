import { PublicKey } from "@solana/web3.js";
import { solToLamports, type ClientKind, type ScrapedPayment } from "@speakpay/shared";
import { evidenceHashBytes, evidenceHashHex } from "@speakpay/shared/evidence";

import { ElevenLabsError, transcribe } from "@/lib/elevenlabs";
import { requireEnv } from "@/lib/env";
import { findMerchantUrl, scrapeMerchant } from "@/lib/firecrawl";
import { HttpError, errorResponse } from "@/lib/http";
import { parseVoiceIntent } from "@/lib/parse-intent";
import { client as clientSchema, pubkey } from "@/lib/schemas";
import { sendGuardedTransfer } from "@/lib/transfer";
import { copy } from "@/lib/tts-copy";
import { readVaultByPda } from "@/lib/vault";
import { finishRun, type RunOutcome } from "@/lib/voice-run";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

// Voice → STT → Groq strict intent (with NIM + regex failover) → Firecrawl /v2/search + /v2/scrape (injection guard) →
// check-only summary OR evidence hash + delegate execute_guarded_transfer → Supabase audit row → TTS.
export async function POST(req: Request) {
  const t0 = Date.now();
  const timings = { stt: 0, scrape: null as number | null, chain: null as number | null, tts: null as number | null, total: 0 };

  try {
    const form = await req.formData().catch(() => {
      throw new HttpError(400, "BAD_REQUEST", "Body must be multipart/form-data");
    });
    const audio = form.get("audio");
    if (!(audio instanceof Blob) || audio.size === 0) throw new HttpError(400, "BAD_REQUEST", "audio file is required");
    if (audio.size > MAX_AUDIO_BYTES) throw new HttpError(413, "AUDIO_TOO_LARGE", "audio must be 5 MB or less");
    const vaultPda = new PublicKey(pubkey.parse(form.get("vault_pda")));
    const ownerPubkey = pubkey.parse(form.get("owner_pubkey"));
    const client: ClientKind = clientSchema.parse(form.get("client"));
    const rawLang = form.get("language");
    const language = typeof rawLang === "string" && rawLang.trim() ? rawLang.trim() : "en";
    const appUrl = requireEnv("NEXT_PUBLIC_APP_URL");

    const live = await readVaultByPda(vaultPda);
    if (live.vault.owner !== ownerPubkey) throw new HttpError(403, "NOT_VAULT_OWNER", "owner_pubkey does not own this vault");
    const vault = live.vault;

    // Every final exit goes through finish(): one real audit row + spoken verdict.
    const finish = (r: Omit<RunOutcome, "vaultPda" | "client" | "language">) =>
      finishRun({ ...r, vaultPda: vault.vault_pda, client, language }, timings, t0);

    // 1. Speech-to-text (ElevenLabs Scribe).
    let transcript: string;
    const tStt = Date.now();
    try {
      const name = audio instanceof File && audio.name ? audio.name : "command.m4a";
      transcript = await transcribe(audio, name, language);
    } catch (e) {
      timings.stt = Date.now() - tStt;
      const code = e instanceof ElevenLabsError ? e.code : "STT_FAILED";
      return finish({ status: "ERROR", transcript: "", intent: { action: "unknown" }, speech: copy.sttError(), errorCode: code });
    }
    timings.stt = Date.now() - tStt;
    if (!transcript) {
      return finish({ status: "ERROR", transcript, intent: { action: "unknown" }, speech: copy.emptyTranscript(), errorCode: "EMPTY_TRANSCRIPT" });
    }

    // 2. Intent — Groq structured output (with fast failover, transcript only).
    const { intent } = await parseVoiceIntent(transcript, appUrl);
    if (intent.action === "FREEZE_VAULT") {
      // Owner-only: do NOT call Firecrawl or mutate vault; client signs toggle_freeze(true) via Phantom/MWA.
      return finish({ status: "FREEZE_REQUESTED", transcript, intent, speech: copy.freezeRequested(), nextAction: "sign_freeze" });
    }
    if (intent.action === "UNSUPPORTED") {
      return finish({ status: "PRECHECK_FAILED", transcript, intent, speech: copy.unsupportedIntent(), errorCode: "UNSUPPORTED_INTENT" });
    }

    // 3. Resolve targetUrl (PAY_URL directly or SEARCH_AND_PAY via Firecrawl /v2/search).
    const tScrape = Date.now();
    let targetUrl: string | null = null;
    if (intent.action === "PAY_URL") {
      targetUrl = intent.target_url;
    } else if (intent.action === "SEARCH_AND_PAY") {
      const q = intent.search_query?.trim() || transcript;
      const search = await findMerchantUrl(q);
      if (search.kind === "not_found") {
        timings.scrape = Date.now() - tScrape;
        return finish({ status: "PRECHECK_FAILED", transcript, intent, speech: copy.searchNotFound(), errorCode: "SEARCH_NOT_FOUND" });
      }
      if (search.kind === "error") {
        timings.scrape = Date.now() - tScrape;
        return finish({ status: "ERROR", transcript, intent, speech: copy.scrapeError(), errorCode: search.code });
      }
      targetUrl = search.url;
    }

    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      timings.scrape = Date.now() - tScrape;
      return finish({ status: "PRECHECK_FAILED", transcript, intent, speech: copy.searchNotFound(), errorCode: "INVALID_TARGET_URL" });
    }

    // 4. Firecrawl live /v2/scrape with top-level checkPromptInjection: true. A 403 stops everything here.
    const scrape = await scrapeMerchant(targetUrl);
    timings.scrape = Date.now() - tScrape;
    const base = { transcript, intent, targetUrl };
    if (scrape.kind === "injection") {
      return finish({
        ...base,
        status: "INJECTION_BLOCKED",
        scraped: { firecrawl_error: scrape.raw } as Record<string, unknown>,
        speech: copy.injection(),
        errorCode: "SCRAPE_PROMPT_INJECTION_DETECTED",
      });
    }
    if (scrape.kind === "error") {
      return finish({ ...base, status: "ERROR", speech: copy.scrapeError(), errorCode: scrape.code });
    }

    const data: ScrapedPayment = scrape.data;
    const scraped = scrape.raw;
    const itemName = data.item_name ?? data.plan_name ?? "";
    const vendorName = data.vendor_name ?? "";

    // 5. Check-Only path (execute_payment === false): 0 SOL moved, log live scrape + evidence_hash.
    if (!intent.execute_payment) {
      const evidenceTs = Math.floor(Date.now() / 1000);
      const evidenceHash = evidenceHashHex({
        vault_pda: vault.vault_pda,
        recipient_pubkey: data.recipient_wallet ?? vault.vault_pda,
        amount_lamports: 0,
        evidence_ts: evidenceTs,
        transcript,
        scraped_json: scraped,
      });
      return finish({
        ...base,
        status: "PASSED",
        scraped,
        amount: 0,
        recipient: data.recipient_wallet,
        evidenceTs,
        evidenceHash,
        errorCode: "CHECK_ONLY",
        speech: copy.checkOnlySummary(vendorName, itemName, data.price_amount, data.price_currency),
      });
    }

    // 6. Execute Payment path (execute_payment === true): validate price_sol, recipient, and spoken max.
    if (data.price_sol === null || data.price_sol <= 0) {
      const isOtherCurrency = data.price_currency && data.price_currency.toUpperCase() !== "SOL";
      return finish({
        ...base,
        status: "PRECHECK_FAILED",
        scraped,
        speech: isOtherCurrency ? copy.unsupportedCurrency(data.price_currency) : copy.missingField(),
        errorCode: isOtherCurrency ? "UNSUPPORTED_CURRENCY" : "MISSING_FIELD_PRICE_SOL",
      });
    }
    if (!data.recipient_wallet) {
      return finish({ ...base, status: "PRECHECK_FAILED", scraped, speech: copy.missingField(), errorCode: "MISSING_FIELD_RECIPIENT_WALLET" });
    }

    let recipient: PublicKey;
    try {
      recipient = new PublicKey(data.recipient_wallet);
    } catch {
      return finish({ ...base, status: "PRECHECK_FAILED", scraped, speech: copy.badWallet(), errorCode: "INVALID_RECIPIENT" });
    }

    const price = data.price_sol;
    if (intent.max_willing_sol !== null && price > intent.max_willing_sol) {
      return finish({
        ...base,
        status: "PRECHECK_FAILED",
        scraped,
        speech: copy.priceTooHigh(price, intent.max_willing_sol),
        errorCode: "PRICE_ABOVE_SPOKEN_MAX",
      });
    }

    const amount = solToLamports(price);
    if (vault.is_frozen) {
      return finish({
        ...base,
        status: "PRECHECK_FAILED",
        scraped,
        amount,
        recipient: recipient.toBase58(),
        speech: copy.frozenOffchain(),
        errorCode: "VAULT_FROZEN_OFFCHAIN",
      });
    }

    // 7. Evidence hash binds transcript + scraped page + payment (PRD §6.6).
    const evidence = {
      vault_pda: vault.vault_pda,
      recipient_pubkey: recipient.toBase58(),
      amount_lamports: amount,
      evidence_ts: Math.floor(Date.now() / 1000),
      transcript,
      scraped_json: scraped,
    };
    const evidenceHash = evidenceHashHex(evidence);
    const paid = { ...base, scraped, amount, recipient: evidence.recipient_pubkey, evidenceTs: evidence.evidence_ts, evidenceHash };

    // 8. Agent delegate executes inside on-chain limits immediately (no 30s wait).
    const tChain = Date.now();
    const result = await sendGuardedTransfer({
      programId: live.accounts.programId,
      policyVault: live.accounts.policyVault,
      vaultFunds: live.accounts.vaultFunds,
      recipient,
      amountLamports: amount,
      evidenceHash: evidenceHashBytes(evidence),
      skipPreflight: false,
    });
    timings.chain = Date.now() - tChain;

    if (result.ok) {
      return finish({
        ...paid,
        status: "PASSED",
        signature: result.signature,
        speech: copy.passed(vendorName || "the merchant", itemName, amount),
      });
    }
    if (result.policyError) {
      return finish({
        ...paid,
        status: "ONCHAIN_REJECTED",
        signature: result.signature,
        errorCode: result.policyError.name,
        errorNumber: result.policyError.number,
        speech: copy.onchainRejected(result.policyError.name),
      });
    }
    return finish({ ...paid, status: "ERROR", signature: result.signature, errorCode: result.code, speech: copy.chainError() });
  } catch (e) {
    return errorResponse(e);
  }
}
