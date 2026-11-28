import "server-only";

import { explorerTxUrl, type ClientKind, type Intent, type PendingPayment, type RunStatus, type Timings, type VoiceCommandResponse } from "@speakpay/shared";
import { NextResponse } from "next/server";

import { insertAuditRun } from "./audit";
import { localizeSpeech, speak } from "./elevenlabs";
import type { PendingRow } from "./pending";

export interface RunOutcome {
  vaultPda: string;
  client: ClientKind;
  language?: string;
  status: RunStatus;
  transcript: string;
  intent: Intent;
  speech: string;
  scraped?: Record<string, unknown> | null;
  targetUrl?: string | null;
  evidenceTs?: number | null;
  evidenceHash?: string | null;
  amount?: number | null;
  recipient?: string | null;
  signature?: string | null;
  errorCode?: string | null;
  errorNumber?: number | null;
  nextAction?: "none" | "sign_freeze";
}

/** Every final outcome: speak the verdict, write one real audit row, answer the client (PRD §6.4). */
export async function finishRun(r: RunOutcome, timings: Timings, t0: number): Promise<NextResponse<VoiceCommandResponse>> {
  const spokenText = await localizeSpeech(r.speech, r.language);
  const tTts = Date.now();
  const tts = await speak(spokenText, r.language);
  timings.tts = Date.now() - tTts;
  timings.total = Date.now() - t0;
  const runId = await insertAuditRun({
    vault_pda: r.vaultPda,
    client: r.client,
    kind: "voice",
    parent_run_id: null,
    transcript: r.transcript,
    intent: r.intent,
    target_url: r.targetUrl ?? null,
    scraped_json: r.scraped ?? null,
    evidence_ts: r.evidenceTs ?? null,
    evidence_hash: r.evidenceHash ?? null,
    status: r.status,
    error_code: r.errorCode ?? null,
    error_number: r.errorNumber ?? null,
    tx_signature: r.signature ?? null,
    amount_lamports: r.amount ?? null,
    recipient_pubkey: r.recipient ?? null,
    speech_text: spokenText,
    timings_ms: timings,
  });
  return NextResponse.json({
    run_id: runId ?? "",
    status: r.status,
    transcript: r.transcript,
    intent: r.intent,
    scraped_json: r.scraped ?? null,
    evidence_hash: r.evidenceHash ?? null,
    amount_lamports: r.amount ?? null,
    recipient_pubkey: r.recipient ?? null,
    tx_signature: r.signature ?? null,
    explorer_url: r.signature ? explorerTxUrl(r.signature) : null,
    // A completed payment is never hidden behind an audit failure (it is still on-chain).
    error_code: runId ? (r.errorCode ?? null) : (r.errorCode ?? "AUDIT_WRITE_FAILED"),
    error_number: r.errorNumber ?? null,
    next_action: r.nextAction ?? "none",
    speech_text: spokenText,
    tts_audio_base64: tts,
    timings_ms: timings,
    pending: null,
  });
}

/** The details the owner checks before approving. */
export function pendingView(row: PendingRow): PendingPayment {
  const s = row.scraped_json as { vendor_name?: unknown; plan_name?: unknown; terms_summary?: unknown };
  return {
    pending_id: row.id,
    expires_at: row.expires_at,
    vendor_name: typeof s.vendor_name === "string" ? s.vendor_name : "Merchant",
    plan_name: typeof s.plan_name === "string" ? s.plan_name : "",
    terms_summary: typeof s.terms_summary === "string" ? s.terms_summary : null,
    target_url: row.target_url,
    amount_lamports: row.amount_lamports,
    recipient_pubkey: row.recipient_pubkey,
    evidence_hash: row.evidence_hash,
  };
}

/** Answer for a verified payment that now waits for approval. No audit row yet: nothing has happened. */
export async function awaitingApproval(row: PendingRow, speech: string, timings: Timings, t0: number): Promise<NextResponse<VoiceCommandResponse>> {
  const tTts = Date.now();
  const tts = await speak(speech);
  timings.tts = Date.now() - tTts;
  timings.total = Date.now() - t0;
  return NextResponse.json({
    run_id: "",
    status: "AWAITING_APPROVAL",
    transcript: row.transcript,
    intent: row.intent,
    scraped_json: row.scraped_json,
    evidence_hash: row.evidence_hash,
    amount_lamports: row.amount_lamports,
    recipient_pubkey: row.recipient_pubkey,
    tx_signature: null,
    explorer_url: null,
    error_code: null,
    error_number: null,
    next_action: "none",
    speech_text: speech,
    tts_audio_base64: tts,
    timings_ms: timings,
    pending: pendingView(row),
  });
}
