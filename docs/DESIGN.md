# SpeakPay Design System

**Speak to pay.** The product is calm, protective and trustworthy: a guardian for your money that you
talk to. The UI is Phantom-inspired: rounded surfaces, pill navigation, big friendly type and
lavender-on-dark, all in our own plum palette. Web (`apps/web/app/dashboard`) follows this today;
the Android app adopts the same rules next.

## Brand

| Item | Decision |
|---|---|
| Name / tagline | **SpeakPay** · "Speak to pay" · main button: **"Hold to speak"** |
| Logo | **Closing Wave**: a spoken waveform that curls around itself into a coin (Canva concept 02). Source: `apps/web/app/dashboard/_components/logo.tsx` (SVG, uses `currentColor`). App icon: lavender mark on a Royal Plum tile (`apps/web/app/icon.svg`). |
| Font | **Figtree** (free, Google Fonts / `@fontsource-variable/figtree`), close in feel to Phantom's own font, which is proprietary and can't be shipped. Numbers use tabular figures; monospace only for addresses and hashes. |
| Icons | **Lucide**, thin line, 1.75 stroke, never inside circles or boxes (except status icons in tinted rounds). `lucide-react` on web, `lucide-react-native` on Android. |
| Theme | Light and dark **follow the device** by default; Profile & settings has two switches, "Match my device" and "Dark mode", to override it. |
| Avatar | No photos: a soft colour (lavender, mint, ice, butter, blush, lilac) + the username's first letter; a person icon until a username is set. |
| Status marks | One tinted circle with a **bare, bold glyph**: tick (paid), shield ✕ (blocked), **ice cube with the shield inside** (frozen, custom SVG). No circle-in-a-circle. |

## Colour tokens (all text pairs pass WCAG AA)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#FAF8FD` | `#0F0A16` | Page |
| `--surface` | `#FFFFFF` | `#1A1324` | Cards |
| `--surface-2` | `#F3EEFC` | `#241B30` | Inputs, inactive pills |
| `--line` | `#E8E2F1` | `#2E2540` | Borders |
| `--text` | `#1A1226` | `#F4F0FA` | Body |
| `--text-muted` | `#6E6480` | `#A89CBC` | Secondary |
| `--primary` / `--primary-text` | Royal Plum `#3D1766` / white | Lavender `#C9B6F2` / `#1B0B2E` | Buttons, mic, active pill |
| `--paid` / `--paid-soft` | Emerald `#0B6B4B` / mint `#DDF5EA` | `#3DBE8B` / 14 % | Paid only |
| `--blocked` / `--blocked-soft` | Flame `#C21F27` / `#FDE4E2` | `#FF5A4E` / 14 % | Blocked, rejected, errors |
| `--frozen` / `--frozen-soft` | Deep ice `#156D91` / ice `#E3F6FD` | Ice `#8FDCF7` / 12 % | Frozen only |

Green, red and ice are **status colours only** and never decoration. Pure ice blue fails contrast as text on white, so in light mode ice is a fill and the deep ice carries text.

Shape: cards 20 px radius, fields 14 px, buttons and pills fully round. Depth: soft plum-tinted shadow in light mode, none in dark mode.

## Navigation (identical names on web and Android)

**Speak · Activity · Vault**, in that order.

- Phone and tablet (web < 1024 px and Android): a header (avatar → Profile & settings, page title, light/dark switch, and on web a bell) plus a **bottom dock**. Each tab has an icon and an 11 px label, at least 56 px tall, and sits above the home indicator. A frosted background and a 1 px top border separate it from the content. The active tab gets a **filled** icon, the brand colour and a bold label, and a pill springs across to it.
- Desktop (≥ 1024 px, the "Overview" layout): a slim **icon rail** on the page background (no dark panel). It shows the logo tile, then Speak, Activity and Vault as **bold, filled icons** (white in dark mode, ink in light mode), a divider, Settings, and Help at the bottom. The active tile springs between items. Click the rail or the logo to show labels. A header carries the page title, "Search activity…", a sun/moon switch, a bell (latest 5 runs, with a dot when something new happened) and the avatar with @username and the short wallet address.
- Pages slide in from the side you are moving towards. Haptics: light for tabs and filters, medium for the mic, success or warning for results (Android; `navigator.vibrate` on web where supported).
- No tutorial. Every setup step has a **back** button; Funds → back lets you change the rules you just created.

## Screens

| Screen | Contents |
|---|---|
| **Welcome** | Two floating cards showing the default limits (per payment, per day) and two silver coins, then "Speak to pay." and one **Get started** button. No sign-up: the wallet is the account. |
| **First run (web)** | Welcome → Connect → Profile → Rules → Funds (4 dots), each with a back button. |
| **First run (Android)** | Welcome → Profile → Create PIN (6 digits, confirm) → Fingerprint (optional; skipped if no sensor) → Connect → Rules → Funds (6 dots after Welcome). Later launches open the **lock screen** (fingerprint first if on, PIN always); the app re-locks after 60 s in the background. |
| **Setup 1 · Connect** | Logo, "Speak to pay.", wallet rows (wallet's own icon + chevron), Devnet note. Progress dots. |
| **Setup 2 · Rules** | Presets **Careful / Balanced / Flexible**, each one plain sentence; "Customise" (per payment, per day, wait between payments); "Who can it pay?" (trusted wallet, prefilled with the demo merchant). |
| **Setup 3 · Add funds** | 0.1 / 0.2 / 0.5 SOL chips → wallet approval. |
| **Speak** (home) | Balance card (balance · Ready / Wait Ns / Frozen / No funds · spent-today bar), the **speak stage** (sphere, status line, what you said, mic), result card with "View receipt", Recent (3) with View all. |
| **Activity** | Filters (All · Paid · Stopped · Frozen), rows grouped by day in plain language. On desktop the **receipt stays beside the list**; on phones it opens as a sheet. |
| **Receipt** (sheet) | Status icon, title, amount, "Verify on Solana", what you said, what the page showed, paid to, when, Explorer button, collapsed Technical details. Bottom sheet on phones, side sheet on desktop. |
| **Vault** | The **holographic vault card** (lavender → mint → ice → blush, with a slow sheen): logo, DEVNET, balance, @username, short vault address. It frosts over with the ice cube when frozen. Quick actions: Freeze/Unfreeze · Add funds · Withdraw (tap twice). Spent today, Your rules (4 rows + Edit), collapsed **Security test & demo checks**. No chart for now. |
| **Profile & settings** (drawer) | Boxless rows; only the **Wallet** is a card. Avatar + @username + avatar colour, Voice (live words switch), Security (Android: fingerprint switch, Lock now), Appearance (Match my device, Dark mode, **Language** dropdown with flags), Wallet + Disconnect, Help, About. |
| **Language** (setup step 1 and Settings → Appearance) | A dropdown (web: accessible listbox with arrow keys, Enter, Esc; Android: field that opens a list sheet) with English, Yorùbá, Igbo, Spanish, French and a small vector flag each. It changes the main screens (welcome, language step, navigation, Speak, approval, settings), the language ElevenLabs listens in, live words, and spoken replies (Spanish/French; English for Yorùbá/Igbo until the voice supports them). |
| **Approve before paying** | After you speak, a verified payment is held. A notification appears (web: a bar under the header; Android: a banner) with a green **Proceed**. It opens the details sheet: amount, merchant and plan, the full recipient wallet (copy / Explorer), page checked, terms, what you said, your remaining limits, and a countdown (2 min). The green **Proceed · pay** sends it (Android: then 6-digit PIN or fingerprint). **Cancel payment** logs Cancelled. Green is used only for this button: it's the one that moves money. |

All wording comes from one place: `apps/web/lib/client/describe-run.ts` (tested).

## The speak stage

| Moment | Look |
|---|---|
| Ready | A glass **sphere** in the vault card's colours (lavender, mint, ice, blush lights drifting slowly inside a plum ball, with fine grain and a bright rim). Below it: "Tap or hold the mic and say what you want to pay for", the **mic** (a lavender-to-mint gradient button in a thin ring) and "Try saying" chips. |
| Press | Spring press to 0.92 (`cubic-bezier(0.34, 1.56, 0.64, 1)`) and the mic icon hops. Tap = tap mode (tap Send or the mic again to finish, ✕ to cancel). Hold = release sends. Space does the same on web. |
| Listening | Deep plum spreads out of the mic to fill the card. "SpeakPay is listening…". The mic icon turns into **five equalizer bars** driven by the real mic level, three rings ripple out one after another, and the sphere's lights speed up and swell with your voice. The words you are saying appear underneath as you talk: committed words bright, words still forming in light grey. They come from **ElevenLabs Scribe v2 Realtime** on both web and Android (single-use token from `/api/stt-token`; can be turned off in Settings). The payment always uses the final REST transcript. |
| Processing | "Processing…" with a spinning ring round the mic; the words shimmer. |
| Paid / Stopped / Frozen | The sphere dims and a white badge pops on it with a bold tick (emerald), shield ✕ (flame) or ice cube (ice). The result title fades in word by word, with "You said …" underneath. It clears after about 3 s. |

Everything stops under `prefers-reduced-motion`.

## Android (built)

Tokens in `constants/theme.ts` (same values as web) via `PrefsProvider`; `userInterfaceStyle: "automatic"`; Figtree via `@expo-google-fonts/figtree`; `lucide-react-native`; header + bottom dock + avatar drawer; speak sphere, mic and plum flood drawn with `react-native-svg` gradients and Reanimated (springs for presses and the dock pill); `expo-audio` metering; 6-digit PIN (salted PBKDF2 in `expo-secure-store`, 5 tries then a 30 s lockout) + optional fingerprint (`expo-local-authentication`). Copy comes from `features/shared/describe-run.ts`, a copy of the web file — keep both identical. Page motion uses the same ease (`bezier(0.22, 1, 0.36, 1)`, 160–340 ms); presses and indicators use springs.
