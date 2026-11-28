import { PublicKey } from "@solana/web3.js";
import { LIVE_STT_MAX_SESSION_SECS, LIVE_STT_MODEL_ID, type SttTokenResponse } from "@speakpay/shared";
import { NextResponse } from "next/server";
import { z } from "zod";

import { createLiveSttToken, ElevenLabsError } from "@/lib/elevenlabs";
import { HttpError, errorResponse, parseJson } from "@/lib/http";
import { pubkey } from "@/lib/schemas";
import { readVaultByPda } from "@/lib/vault";

export const runtime = "nodejs";

const body = z.object({ vault_pda: pubkey, owner_pubkey: pubkey });

// Live words preview (PRD §6.4a): a single-use ElevenLabs realtime STT token, only for the owner of a
// real vault (same gate as /api/voice-command). The API key never leaves the server.
export async function POST(req: Request) {
  try {
    const { vault_pda, owner_pubkey } = await parseJson(req, body);
    const live = await readVaultByPda(new PublicKey(vault_pda));
    if (live.vault.owner !== owner_pubkey) throw new HttpError(403, "NOT_VAULT_OWNER", "owner_pubkey does not own this vault");
    const res: SttTokenResponse = { token: await createLiveSttToken(), model_id: LIVE_STT_MODEL_ID, max_session_secs: LIVE_STT_MAX_SESSION_SECS };
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof ElevenLabsError) return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: 502 });
    return errorResponse(e);
  }
}
