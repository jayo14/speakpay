import "server-only";

import { PENDING_PAYMENT_TTL_SECS, type ClientKind, type Intent, type Timings } from "@speakpay/shared";

import { HttpError } from "./http";
import { supabaseAdmin } from "./supabase-server";

// Spoken payments waiting for the owner's approval (supabase/migrations/003_pending_payments.sql).

export interface PendingRow {
  id: string;
  vault_pda: string;
  owner_pubkey: string;
  client: ClientKind;
  transcript: string;
  intent: Intent;
  target_url: string;
  scraped_json: Record<string, unknown>;
  evidence_ts: number;
  evidence_hash: string;
  amount_lamports: number;
  recipient_pubkey: string;
  timings_ms: Timings;
  state: "pending" | "confirmed" | "cancelled";
  expires_at: string;
  created_at: string;
}

export type NewPending = Omit<PendingRow, "id" | "state" | "expires_at" | "created_at">;

export async function createPending(row: NewPending): Promise<PendingRow> {
  const expires_at = new Date(Date.now() + PENDING_PAYMENT_TTL_SECS * 1000).toISOString();
  const { data, error } = await supabaseAdmin()
    .from("pending_payments")
    .insert({ ...row, expires_at })
    .select("*")
    .single();
  if (error || !data) throw new HttpError(500, "PENDING_WRITE_FAILED", `Could not hold the payment for approval: ${error?.message ?? "no row"}`);
  return data as PendingRow;
}

/**
 * Atomically moves a still-valid pending payment to `confirmed` or `cancelled` and returns it.
 * Single use: a second confirm, a confirm after cancel, or one after expiry finds nothing.
 */
export async function claimPending(id: string, owner: string, to: "confirmed" | "cancelled"): Promise<PendingRow> {
  const sb = supabaseAdmin();
  const query = sb.from("pending_payments").update({ state: to }).eq("id", id).eq("owner_pubkey", owner).eq("state", "pending");
  // Cancelling an expired payment is harmless; confirming one is not allowed.
  const { data, error } = await (to === "confirmed" ? query.gt("expires_at", new Date().toISOString()) : query).select("*").maybeSingle();
  if (error) throw new HttpError(500, "PENDING_READ_FAILED", error.message);
  if (data) return data as PendingRow;

  const { data: existing } = await sb.from("pending_payments").select("state, expires_at, owner_pubkey").eq("id", id).maybeSingle();
  if (!existing || existing.owner_pubkey !== owner) throw new HttpError(404, "PENDING_NOT_FOUND", "No payment is waiting with that id");
  if (existing.state !== "pending") throw new HttpError(409, "PENDING_ALREADY_DECIDED", `This payment was already ${existing.state}`);
  throw new HttpError(410, "PENDING_EXPIRED", "This payment waited too long for approval. Say it again to start over.");
}
