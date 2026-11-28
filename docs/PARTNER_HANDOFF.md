# Backend Handoff from the Frontend Redesign

Branch `claude/frontend-ux-redesign` → PR #9. The redesign started as frontend-only, but two backend
changes were made in this PR at the product owner's request. Please review them, run the migration,
and test with real keys.

## ✅ Already built in PR #9 (please review)

### A. Approve before paying (replaces the old "cancel countdown" idea)
A spoken payment is **no longer sent straight away**. Flow:
`/api/voice-command` → STT → intent → Firecrawl guard → prechecks → evidence hash → **held** →
answers `status: "AWAITING_APPROVAL"` with a `pending` object (amount, merchant, full recipient wallet,
page, terms, evidence hash, `expires_at`). The app shows a notification → details sheet → green
**Proceed** (Android also asks for the 6-digit PIN or fingerprint) → `POST /api/voice-command/confirm`.
"Cancel payment" → `POST /api/voice-command/cancel`.

- Files: `apps/web/app/api/voice-command/route.ts`, `.../confirm/route.ts`, `.../cancel/route.ts`,
  `apps/web/lib/pending.ts` (store + single-use claim), `apps/web/lib/voice-run.ts` (shared audit + TTS +
  response), `apps/web/lib/tts-copy.ts` (2 new lines), `packages/shared` (`VoiceStatus`, `PendingPayment`,
  `PENDING_PAYMENT_TTL_SECS = 120`, `RUN_STATUSES` + `CANCELLED`).
- Confirm is single use: an atomic `update … where state = 'pending' and expires_at > now()` claim. Errors:
  404 not found / wrong owner, 409 already decided, 410 expired. It re-derives the evidence hash from the
  stored preimage (409 `EVIDENCE_MISMATCH` if it differs) and re-checks `is_frozen` before sending.
- No audit row is written while a payment waits; the decision writes exactly one (`PASSED`,
  `ONCHAIN_REJECTED`, `ERROR`, `PRECHECK_FAILED` if frozen meanwhile, or `CANCELLED`). Expired = nothing sent,
  no row.
- Unchanged: freeze, blocked pages, prechecks and `/api/simulate-rogue` (still immediate).

**You need to run:** `supabase/migrations/003_pending_payments.sql` (`pnpm db:push`). It adds `CANCELLED`
to the `audit_runs.status` check and creates `pending_payments` (RLS on, no policies, service role only,
not in Realtime). **Until it runs, every spoken payment fails with `PENDING_WRITE_FAILED`.**

### B. Live words while you talk: `POST /api/stt-token`
Mints an ElevenLabs single-use `realtime_scribe` token (20 s session cap) for the owner of a real vault;
clients stream 16 kHz PCM to Scribe v2 Realtime for the grey "words as you speak" preview. Display only;
the payment still uses the REST transcript. Files: `apps/web/app/api/stt-token/route.ts`,
`apps/web/lib/elevenlabs.ts` (`createLiveSttToken`), `packages/shared/src/live-stt.ts`. AGENTS.md §5.3 was
amended to allow this one WebSocket use. No new env vars (uses `ELEVENLABS_API_KEY`).
Note: ElevenLabs STT usage roughly doubles (live preview + final transcript).

### C. Android now uploads WAV
The phone records with `@siteed/audio-studio` (16 kHz mono WAV, sent as `command.wav`, `audio/wav`)
instead of M4A. Please confirm `/api/voice-command` + ElevenLabs STT accept it in a real run.

### D. Intent understanding with Groq → NVIDIA NIM → Anthropic
`apps/web/lib/intent-llm.ts` + `apps/web/lib/llm-race.ts`. The grammar runs first; only "unknown" goes to
the LLM chain (transcript only, strict JSON, merchant from the registry). Hedged at 700 ms, capped at
2.5 s, then the grammar result is used. New env vars: `GROQ_API_KEY`, `GROQ_INTENT_MODELS`,
`NVIDIA_API_KEY`, `NVIDIA_INTENT_MODEL`, `INTENT_LLM_HEDGE_MS`, `INTENT_LLM_BUDGET_MS`
(`INTENT_LLM_ENABLED` now defaults to `true`). Please confirm the Groq model names against
`GET https://api.groq.com/openai/v1/models` before the demo.

### E. Languages
`/api/voice-command` takes an optional `language` form field (`en|yo|ig|es|fr`), `/confirm` and `/cancel` an
optional `language` JSON field. STT and live STT use the ElevenLabs code from `packages/shared/src/i18n.ts`
(`yor`, `ibo` for Yorùbá and Igbo); spoken replies are Spanish/French where chosen, English otherwise.
Please check ElevenLabs accepts `yor` and `ibo` in a real run.

## Please test with real keys
1. Run migration 003. 2. Speak a Dev3pack payment → the sheet shows the right wallet and amount →
Proceed → PASSED with a real signature. 3. Cancel one → `CANCELLED` row. 4. Wait 2 minutes → Proceed is
disabled and confirm returns 410. 5. Confirm the same `pending_id` twice → 409. 6. Live words appear while
speaking (web and Android). 7. Say "lock down my money" → freeze request (via Groq). 8. Block Groq
(wrong key) → NVIDIA answers instead. 9. Spanish: "paga a Dev3pack el plan Starter" → approval sheet, reply in Spanish.

## Still open (not built)

1. **Pay by wallet address** (typed, not spoken): a route such as `POST /api/pay-address
   { vault_pda, recipient, amount_lamports }` (owner-authenticated) running the same prechecks +
   approval + `execute_guarded_transfer`, with its own audit `kind`. The on-chain allowlist still applies.
2. **Payment notifications outside the app** (push / email): needs the Expo push token per wallet, a sender
   on each audit row, and an opt-in. Don't put contact details in `audit_runs` (public read).
3. **Languages, remaining**: spoken replies in Yorùbá and Igbo (needs a voice model that speaks them, e.g. test
   `eleven_v3`), translated Activity/Vault/receipt screens, and a native-speaker review of the Yorùbá and Igbo
   strings in `packages/shared/src/i18n.ts`.
4. Later ideas (`docs/IDEAS.md`): global unique @usernames, saved payees.

## Changed defaults
- "Who can it pay?" now starts **empty** (any shop that passes the checks). The owner can paste one wallet to
  lock payments to it. PRD §2 demo constants were updated to match.
- The "Cancel window before paying" setting was removed (replaced by approve-before-paying).

## Not needed from backend
App lock (PIN + fingerprint), light/dark, language picker, receipts, plain-language activity, presets,
avatars and the settings drawer are all frontend-only.

## FYI: one-line frontend change to `apps/mobile/polyfill.js`
`TurboModuleRegistry.get(...)` → `TurboModuleRegistry?.get?.(...)` so the screens can also render in a
browser (used for design screenshots). Behaviour on Android is unchanged.
