import { PublicKey } from "@solana/web3.js";
import { evidenceHashBytes, evidenceHashHex } from "@speakpay/shared/evidence";

import { errorResponse, HttpError, parseJson } from "@/lib/http";
import { claimPending } from "@/lib/pending";
import { pendingDecision } from "@/lib/pending-decision";
import { sendGuardedTransfer } from "@/lib/transfer";
import { copyFor } from "@/lib/tts-copy";
import { readVaultByPda } from "@/lib/vault";
import { finishRun } from "@/lib/voice-run";

export const runtime = "nodejs";
export const maxDuration = 60;

// The owner checked the details and tapped Proceed (after their PIN on Android): pay exactly what was
// verified. Single use: claimPending fails for an expired, cancelled or already-confirmed payment.
export async function POST(req: Request) {
  const t0 = Date.now();
  try {
    const { pending_id, owner_pubkey, client, language } = await parseJson(req, pendingDecision);
    const copy = copyFor(language);
    const p = await claimPending(pending_id, owner_pubkey, "confirmed");
    const live = await readVaultByPda(new PublicKey(p.vault_pda));
    if (live.vault.owner !== owner_pubkey) throw new HttpError(403, "NOT_VAULT_OWNER", "owner_pubkey does not own this vault");

    // The same evidence that was shown to the owner; refuse if the stored record was altered.
    const evidence = {
      vault_pda: p.vault_pda,
      recipient_pubkey: p.recipient_pubkey,
      amount_lamports: p.amount_lamports,
      evidence_ts: p.evidence_ts,
      transcript: p.transcript,
      scraped_json: p.scraped_json,
    };
    if (evidenceHashHex(evidence) !== p.evidence_hash) throw new HttpError(409, "EVIDENCE_MISMATCH", "The held payment no longer matches its evidence hash");

    const timings = { ...p.timings_ms, chain: null as number | null, tts: null as number | null, total: 0 };
    const s = p.scraped_json as { vendor_name?: string; plan_name?: string };
    const base = {
      vaultPda: p.vault_pda,
      client,
      transcript: p.transcript,
      intent: p.intent,
      targetUrl: p.target_url,
      scraped: p.scraped_json,
      amount: p.amount_lamports,
      recipient: p.recipient_pubkey,
      evidenceTs: p.evidence_ts,
      evidenceHash: p.evidence_hash,
    };

    // The vault may have been frozen while the sheet was open.
    if (live.vault.is_frozen) {
      return finishRun({ ...base, status: "PRECHECK_FAILED", speech: copy.frozenOffchain(), errorCode: "VAULT_FROZEN_OFFCHAIN" }, timings, t0);
    }

    const tChain = Date.now();
    const result = await sendGuardedTransfer({
      programId: live.accounts.programId,
      policyVault: live.accounts.policyVault,
      vaultFunds: live.accounts.vaultFunds,
      recipient: new PublicKey(p.recipient_pubkey),
      amountLamports: p.amount_lamports,
      evidenceHash: evidenceHashBytes(evidence),
      skipPreflight: false,
    });
    timings.chain = Date.now() - tChain;

    if (result.ok) {
      return finishRun({ ...base, status: "PASSED", signature: result.signature, speech: copy.passed(s.vendor_name ?? "the merchant", s.plan_name ?? "", p.amount_lamports) }, timings, t0);
    }
    if (result.policyError) {
      return finishRun(
        {
          ...base,
          status: "ONCHAIN_REJECTED",
          signature: result.signature,
          errorCode: result.policyError.name,
          errorNumber: result.policyError.number,
          speech: copy.onchainRejected(result.policyError.name),
        },
        timings,
        t0,
      );
    }
    return finishRun({ ...base, status: "ERROR", signature: result.signature, errorCode: result.code, speech: copy.chainError() }, timings, t0);
  } catch (e) {
    return errorResponse(e);
  }
}
