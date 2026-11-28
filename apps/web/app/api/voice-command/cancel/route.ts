import { errorResponse, parseJson } from "@/lib/http";
import { claimPending } from "@/lib/pending";
import { pendingDecision } from "@/lib/pending-decision";
import { copyFor } from "@/lib/tts-copy";
import { finishRun } from "@/lib/voice-run";

export const runtime = "nodejs";

// The owner said no on the approval sheet: nothing is sent, and the decision is logged as CANCELLED.
export async function POST(req: Request) {
  const t0 = Date.now();
  try {
    const { pending_id, owner_pubkey, client, language } = await parseJson(req, pendingDecision);
    const copy = copyFor(language);
    const p = await claimPending(pending_id, owner_pubkey, "cancelled");
    return finishRun(
      {
        vaultPda: p.vault_pda,
        client,
        status: "CANCELLED",
        transcript: p.transcript,
        intent: p.intent,
        targetUrl: p.target_url,
        scraped: p.scraped_json,
        amount: p.amount_lamports,
        recipient: p.recipient_pubkey,
        evidenceTs: p.evidence_ts,
        evidenceHash: p.evidence_hash,
        speech: copy.cancelled(),
      },
      { ...p.timings_ms, chain: null, tts: null, total: 0 },
      t0,
    );
  } catch (e) {
    return errorResponse(e);
  }
}
