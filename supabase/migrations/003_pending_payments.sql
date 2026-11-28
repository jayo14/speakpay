-- Approve before paying (PRD §6.4, §7): a spoken payment that passes every check waits here until the
-- owner taps Proceed (and enters their PIN on Android). Server-only: no anon access, no Realtime.

-- New final status for audit rows: the owner cancelled on the approval sheet.
alter table public.audit_runs drop constraint if exists audit_runs_status_check;
alter table public.audit_runs add constraint audit_runs_status_check check (status in
  ('PASSED','INJECTION_BLOCKED','ONCHAIN_REJECTED','FROZEN',
   'FREEZE_REQUESTED','PRECHECK_FAILED','ERROR','CANCELLED'));

create table public.pending_payments (
  id                uuid primary key default gen_random_uuid(),
  vault_pda         text not null,
  owner_pubkey      text not null,
  client            text not null check (client in ('mobile','web','api')),
  transcript        text not null,
  intent            jsonb not null,
  target_url        text not null,
  scraped_json      jsonb not null,
  evidence_ts       bigint not null,
  evidence_hash     text not null check (evidence_hash ~ '^[0-9a-f]{64}$'),
  amount_lamports   bigint not null check (amount_lamports > 0),
  recipient_pubkey  text not null,
  timings_ms        jsonb not null,
  state             text not null default 'pending' check (state in ('pending','confirmed','cancelled')),
  expires_at        timestamptz not null,
  created_at        timestamptz not null default now()
);
create index pending_payments_owner_idx on public.pending_payments (owner_pubkey, created_at desc);

-- RLS on with no policies: only the service role (server) can read or write.
alter table public.pending_payments enable row level security;
grant all privileges on table public.pending_payments to service_role;
