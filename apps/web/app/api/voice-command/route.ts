import { PublicKey } from "@solana/web3.js";
import { languageInfo, solToLamports, type ClientKind, type ScrapedPayment, type Timings } from "@speakpay/shared";
import { evidenceHashHex } from "@speakpay/shared/evidence";

import { ElevenLabsError, transcribe } from "@/lib/elevenlabs";
import { requireEnv } from "@/lib/env";
import { missingFields, scrapeMerchant } from "@/lib/firecrawl";
import { HttpError, errorResponse } from "@/lib/http";
import { resolveIntent } from "@/lib/intent-llm";
import { client as clientSchema, pubkey } from "@/lib/schemas";
import { createPending } from "@/lib/pending";
import { copyFor } from "@/lib/tts-copy";
import { readVaultByPda } from "@/lib/vault";
import { awaitingApproval, finishRun, type RunOutcome } from "@/lib/voice-run";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

// Voice → STT → intent → Firecrawl (injection guard) → prechecks → evidence hash → held for the owner's
// approval (AWAITING_APPROVAL). /confirm then runs execute_guarded_transfer; /cancel logs CANCELLED (PRD §3.1, §6.4).
export async function POST(req: Request) {
  const t0 = Date.now();
  const timings: Timings = { stt: 0, scrape: null, chain: null, tts: null, total: 0 };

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
    // The user's language: ElevenLabs listens in it; replies are spoken in it where the voice supports it.
    const language = languageInfo(form.get("language")?.toString());
    const copy = copyFor(language.code);
    const appUrl = requireEnv("NEXT_PUBLIC_APP_URL");

    const live = await readVaultByPda(vaultPda);
    if (live.vault.owner !== ownerPubkey) throw new HttpError(403, "NOT_VAULT_OWNER", "owner_pubkey does not own this vault");
    const vault = live.vault;

    // Every final exit goes through finish(): one real audit row + spoken verdict.
    const finish = (r: Omit<RunOutcome, "vaultPda" | "client">) => finishRun({ ...r, vaultPda: vault.vault_pda, client }, timings, t0);

    // 1. Speech-to-text (ElevenLabs Scribe).
    let transcript: string;
    const tStt = Date.now();
    try {
      const name = audio instanceof File && audio.name ? audio.name : "command.m4a";
      transcript = await transcribe(audio, name, language.sttCode);
    } catch (e) {
      timings.stt = Date.now() - tStt;
      const code = e instanceof ElevenLabsError ? e.code : "STT_FAILED";
      return finish({ status: "ERROR", transcript: "", intent: { action: "unknown" }, speech: copy.sttError(), errorCode: code });
    }
    timings.stt = Date.now() - tStt;
    if (!transcript) {
      return finish({ status: "ERROR", transcript, intent: { action: "unknown" }, speech: copy.emptyTranscript(), errorCode: "EMPTY_TRANSCRIPT" });
    }

    // 2. Intent — transcript only.
    const { intent, via, ms: intentMs } = await resolveIntent(transcript, appUrl);
    timings.intent = intentMs;
    if (via !== "grammar") console.info(`intent via ${via} in ${intentMs} ms`);
    if (intent.action === "freeze") {
      // Owner-only: the client signs toggle_freeze via MWA, then calls /api/audit/freeze.
      return finish({ status: "FREEZE_REQUESTED", transcript, intent, speech: copy.freezeRequested(), nextAction: "sign_freeze" });
    }
    if (intent.action !== "pay") {
      return finish({ status: "PRECHECK_FAILED", transcript, intent, speech: copy.unknownIntent(), errorCode: "UNKNOWN_INTENT" });
    }

    // 3. Firecrawl live scrape with the injection guard. A 403 stops everything here.
    const tScrape = Date.now();
    const scrape = await scrapeMerchant(intent.target_url);
    timings.scrape = Date.now() - tScrape;
    const base = { transcript, intent, targetUrl: intent.target_url };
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

    // 4. Off-chain prechecks (convenience only — the program is the real boundary).
    const data: ScrapedPayment = scrape.data;
    const scraped = scrape.raw;
    const missing = missingFields(data);
    if (missing.length) {
      return finish({ ...base, status: "PRECHECK_FAILED", scraped, speech: copy.missingField(), errorCode: `MISSING_FIELD_${missing[0]!.toUpperCase()}` });
    }
    let recipient: PublicKey;
    try {
      recipient = new PublicKey(data.recipient_wallet!);
    } catch {
      return finish({ ...base, status: "PRECHECK_FAILED", scraped, speech: copy.badWallet(), errorCode: "INVALID_RECIPIENT" });
    }
    const price = data.price_sol!;
    if (price <= 0) {
      return finish({ ...base, status: "PRECHECK_FAILED", scraped, speech: copy.missingField(), errorCode: "INVALID_PRICE" });
    }
    if (intent.max_price_sol !== null && price > intent.max_price_sol) {
      return finish({ ...base, status: "PRECHECK_FAILED", scraped, speech: copy.priceTooHigh(price, intent.max_price_sol), errorCode: "PRICE_ABOVE_SPOKEN_MAX" });
    }
    const amount = solToLamports(price);
    if (vault.is_frozen) {
      return finish({ ...base, status: "PRECHECK_FAILED", scraped, amount, recipient: recipient.toBase58(), speech: copy.frozenOffchain(), errorCode: "VAULT_FROZEN_OFFCHAIN" });
    }

    // 5. Evidence hash binds transcript + scraped page + payment (PRD §6.6).
    const evidence = {
      vault_pda: vault.vault_pda,
      recipient_pubkey: recipient.toBase58(),
      amount_lamports: amount,
      evidence_ts: Math.floor(Date.now() / 1000),
      transcript,
      scraped_json: scraped,
    };
    const evidenceHash = evidenceHashHex(evidence);

    // 6. Stop here: nothing moves until the owner checks the details and taps Proceed
    //    (POST /api/voice-command/confirm, after their PIN on Android). Cancel → /cancel.
    const pending = await createPending({
      vault_pda: vault.vault_pda,
      owner_pubkey: ownerPubkey,
      client,
      transcript,
      intent,
      target_url: intent.target_url,
      scraped_json: scraped,
      evidence_ts: evidence.evidence_ts,
      evidence_hash: evidenceHash,
      amount_lamports: amount,
      recipient_pubkey: evidence.recipient_pubkey,
      timings_ms: { ...timings },
    });
    return awaitingApproval(pending, copy.awaitingApproval(data.vendor_name!, amount), timings, t0);
  } catch (e) {
    return errorResponse(e);
  }
}
