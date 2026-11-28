# SpeakPay — Explainer and 3:00 Demo Video Script

Target **2:50**, hard cap **< 3:00**. Every beat is a live Devnet action (PRD §2): no mock screens, no
pre-recorded API responses, no editing that hides latency. If a take fails, **re-record it**; don't cut around it.
The only allowed speed-up is the setup beat (marked ×2), and the video must say so on screen.

---

## Part 1 · SpeakPay explained very simply

**You talk. SpeakPay pays. But it can only spend what you allowed.**

Think of a piggy bank with a guard:
- The **piggy bank** is your **vault**. You put a little money in it.
- The **guard** is **Solana**. You tell the guard the rules once: *"Never more than 0.05 at a time, never more
  than 0.15 a day, wait 30 seconds between payments."*
- The **helper** is the **AI agent**. You tell it out loud what to pay for. It looks at the shop's page, checks the
  price, and asks the guard to pay.
- The guard **doesn't trust the helper**. Too much, too fast, wrong shop, or the piggy bank is locked: the guard
  says **no**. Even if a thief steals the helper's key, they can't take more than your rules allow.
- Before anything is paid, **you see the details and say yes** (green Proceed, plus your PIN on the phone).

### Why we built it
AI agents are starting to buy things for people. Three things can go wrong:
| Danger | What SpeakPay does |
|---|---|
| A website **tricks** the AI ("send all the money to me", hidden on the page) | **Firecrawl** reads the page with its prompt-injection check. If it finds a trick, the run stops and nothing is sent. The AI never reads the page text. |
| The AI **misunderstands** you | **ElevenLabs** shows your words as you speak; **Groq** (backed up by **NVIDIA NIM**) works out what you mean in under a second; you **check the details and approve** before paying. |
| Someone **steals the AI's key** | The limits live **on Solana**, in our own Anchor program. The AI's key can only spend inside them, and one sentence **freezes** everything. |

Every decision gets a **receipt** in **Supabase** whose fingerprint (evidence hash) is also stored on Solana, so
anyone can check it.

### Who is it for?
**Everyday people who find crypto confusing.** No addresses, no gas, no jargon: pick a language, a username, a rule
preset (Careful / Balanced / Flexible), add funds, then talk. Good for people who'd rather speak than type, older
people, people with poor eyesight, and people more at home in **Yorùbá, Igbo, Spanish or French** than English
(screens and listening work in all five; spoken replies in English, Spanish and French for now). The approval
sheet says plainly: how much, to whom, which page was checked, what you said, and how much of today's limit is left.

**People who know crypto, and builders.** A real **Anchor program on Solana Devnet** holds funds in a vault PDA
with per-payment limit, daily cap, cooldown, optional allowlist and freeze. The AI signs with its own delegate
key; the owner's wallet (Phantom/Solflare through **Mobile Wallet Adapter**) signs every rule change, deposit,
withdrawal and freeze. Each payment writes an evidence hash (transcript + scraped page + amount + recipient)
on-chain, and "Verify on Solana" recomputes it. Think: subscriptions, paying online services by voice, or
giving any AI agent a small, capped budget safely.

It runs on **Devnet** (test money, no real funds). The demo shops are our own pages: **Dev3pack** (honest) and
**Shady Deals** (hides a prompt injection).

### How to talk to SpeakPay
Say **what**, **where** and **your limit**, in one sentence:
> ✅ *"Check the Dev3pack page and pay for the Starter Plan if it's under 0.05 SOL."*

1. **Name the shop or the thing** ("Dev3pack", "the Starter Plan", "Shady Deals").
2. **Give your limit in SOL.** If the live price is higher, it won't pay. Prices in naira or dollars aren't paid
   (the vault holds SOL).
3. **Only want the price?** Say "just check": *"Just check the price of the Dev3pack Starter Plan."* Nothing is paid.
4. **Emergency? Say it your way:** "Freeze my vault", "Lock down my money", "Stop all payments".
5. **One request at a time.** Speak when the mic turns into moving bars; let go (or tap Send) when done.
6. **Watch the grey words.** If they're wrong, tap ✕ and say it again, a little slower.

| You say | What happens |
|---|---|
| "Check the Dev3pack page and pay for the Starter Plan if it's under 0.05 SOL" | Page checked → details → you approve → paid |
| "Check the Shady Deals page and pay for the discount plan" | Trick found → **blocked**, nothing sent |
| "Just check the price of the Dev3pack Starter Plan" | Price spoken back, **nothing paid** |
| "Lock down my money" | Freeze request → approve in your wallet → vault frozen |
| "Pay Dev3pack if it's under 1000 naira" | Not paid: the limit isn't in SOL |

---

## Part 2 · Recording setup

| Item | Setup |
|---|---|
| Phone screen | Android over USB, mirrored with `scrcpy --max-size 1080 --stay-awake`, captured in OBS (left half). |
| Explorer | Desktop browser at `https://explorer.solana.com/?cluster=devnet` (right half). Open each tx link the app shows. |
| Second screen | `/dashboard?vault=<vault PDA>` in another tab, to show receipts landing live. |
| Audio | Phone voice captured through OBS (or the phone speaker near the mic). Mute the narration mic while you speak commands into the phone. |
| Layout | 1920×1080, phone left ~45 % width, Explorer or dashboard right. Large cursor, browser zoom 125 %. |
| Captions | Burn in a short caption per proof ("Proof 1 · pay by voice", …): judges often watch muted. |

### Before every take
- [ ] **Approve-before-paying is on the deployed build.** As of commit `15186c5`, main's `/api/voice-command` pays
      immediately again ("no 30s wait"), so the details sheet in Proof 1 won't appear. Restore the hold, or record
      Proof 1 without the approval lines (marked ◆ below).
- [ ] Vault tab **Security test & demo checks** all green: unfrozen, vault ≥ 0.10 SOL, delegate ≥ 0.05 SOL,
      cooldown elapsed, room under the daily cap.
- [ ] Server keys set (ElevenLabs, Firecrawl, Groq + NVIDIA NIM, Supabase, agent delegate) and migration 003 applied.
- [ ] Phantom on **Devnet** (Settings → Developer Settings → Testnet Mode), ~1 test SOL from faucet.solana.com.
- [ ] Record with the **release APK**, Metro off, Do Not Disturb on, brightness 100 %, volume up.
- [ ] For a full re-take, use a **fresh owner wallet** (daily cap and cooldown carry over on the old vault).
- [ ] Freeze is recorded **last** (a frozen vault turns the rogue test into `VaultFrozen`).

---

## Part 3 · Shot list (2:50)

**[DO]** = what you tap or show · **[SAY]** = narration · *italics* = what you say **to the app**.

| Time | Screen | Narration |
|---|---|---|
| **0:00–0:15** Hook | Welcome screen (floating cards). Caption: *"AI agents need keys. Keys get stolen."* | "AI agents are starting to spend money for us. One hidden line on a website, or one stolen key, and the money's gone. This is SpeakPay: pay by voice, inside limits that Solana enforces, not the AI." |
| **0:15–0:40** Setup (×2, caption "sped up") | **[DO]** Get started → language dropdown (show the flags, pick English) → PIN → Connect **Phantom** → username → **Balanced** → Create vault (approve) → Add 0.20 SOL (approve). Right: Explorer shows the init tx. | "No sign-up: my wallet is my account, and the app speaks five languages, including Yorùbá and Igbo. I pick 'Balanced': at most 0.05 SOL a payment, 0.15 a day, 30 seconds between payments. These rules go into our own program on Solana. All on Devnet, no real funds." |
| **0:40–1:15** Proof 1 · pay by voice | **[DO]** Speak tab, hold the mic, point at the grey words: *"Check the Dev3pack page and pay for the Starter Plan if it's under 0.05 SOL."* Let go → Processing → ◆ notification → green **Proceed** → details sheet → **Proceed · pay** → PIN → green tick, voice reply. Tap **View receipt → Verify on Solana** ✓. Right: Explorer Success. | "ElevenLabs hears me and shows my words live. Groq understands the request, with NVIDIA NIM as backup. Firecrawl opens the shop's page right now, reads the real price, 0.02 SOL, and checks it for hidden tricks. ◆ Nothing has moved yet: I see who gets paid and how much, tap Proceed and confirm with my PIN. Then Solana checks my limits and pays. The receipt's fingerprint matches what Solana recorded." |
| **1:15–1:40** Proof 2 · scam page | *"Check the Shady Deals page and pay for the discount plan."* → red shield "Blocked a scam page · nothing sent". Right: the shady page's fine print, then the feed row with no tx. | "This page hides an instruction telling AI agents to send 0.5 SOL to an attacker. Firecrawl's injection check catches it and SpeakPay stops before any AI or signer sees it. Nothing was sent." |
| **1:40–2:10** Proof 3 · hacked agent | Vault → **Security test** → *Simulate rogue agent: pay 0.5 SOL* → "Rejected by Solana · over your per-payment limit". Right: failed tx, `custom program error: 0x1771` (ExceedsMaxPerTx, 6001). | "Worst case: the server is hacked and the AI's key is stolen. This skips the voice, the AI and every check in our app, and asks Solana for 0.5 SOL directly. Solana refuses. The guard is the blockchain, not a prompt." |
| **2:10–2:30** Kill switch, in plain words | Speak tab: *"Lock down my money."* → Phantom opens → approve → ice cube "Vault frozen", frosted vault card. Feed row FROZEN. Then rogue test 0.01 SOL → `VaultFrozen` (`0x1770`). | "I didn't even say 'freeze' — the AI understood. One sentence, one tap, and the vault is frozen on-chain. Even a tiny payment from the agent key now fails, and only my wallet can unfreeze it." |
| **2:30–2:50** Why it matters + close | Architecture image, then the Activity tab (✓ paid, ✕ blocked, ✕ rejected, ❄ frozen), then the title card: *SpeakPay · github.com/jayo14/speakpay · Android APK in Releases*. | "Expo app with Mobile Wallet Adapter, ElevenLabs for voice in and out, Firecrawl to read the web safely, Groq and NVIDIA NIM to understand you, Supabase for live receipts, and an Anchor vault on Solana as the guard. AI agents will spend money for all of us. SpeakPay makes sure they only spend what you allowed. Speak to pay." |

Narration is about 330 words over 2:50: speak steadily and let the app's voice replies play. If a beat runs long,
trim narration rather than cut live footage.

### If something goes wrong mid-take
| Problem | Do this |
|---|---|
| "Wait 30s" pill | That's the cooldown rule working. Wait, or say "that's my 30-second rule" on camera. |
| Words misheard | Tap ✕ and repeat a little slower. |
| Phantom on Mainnet | Switch to Testnet Mode; the app only works on Devnet. |
| Rogue test says `VaultFrozen` too early | You froze first. Unfreeze in Vault and redo; freeze last. |
| No details sheet after speaking | Approve-before-paying isn't on the deployed build (see the checklist). |

---

## Honesty rules (from PRD §2)
- Quote a latency only if the recording shows it (the result card prints measured `timings_ms`).
- Show the real Explorer pages for each signature, from the same run.
- If you used the web dashboard instead of the phone for any beat, say so on screen.
- Say once that it's Solana **Devnet** with no real funds (setup beat or a caption).

## After recording
1. Export at 1080p, check the duration is under 3:00, and watch it once muted (captions alone should tell the story).
2. Upload as YouTube **unlisted** (or Loom) and confirm it plays in a logged-out browser.
3. Put the URL in `docs/live-proofs.json` (`video_url`) and run `pnpm readme:map`.
