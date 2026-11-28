import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import type { Intent } from "@speakpay/shared";
import { z } from "zod";

import { flag } from "./env";
import { parseIntent } from "./intent";
import { firstUsable, type Attempt } from "./llm-race";
import { merchantUrl } from "./merchants";

// Understands commands the keyword grammar doesn't ("lock down my money" → freeze, other languages),
// PRD §6.2 step 5. Receives the TRANSCRIPT ONLY — never Firecrawl output. The model can only name a
// merchant from our registry; the URL is still resolved server-side, and every payment still goes
// through the page check and the owner's approval, so a wrong guess can never send money by itself.
//
// Speed: the grammar runs first (instant). The LLM is asked only when the grammar returns "unknown".
// Providers: Groq (each model in GROQ_INTENT_MODELS) → NVIDIA NIM → Anthropic (if a key is set).
// A slow provider is hedged after INTENT_LLM_HEDGE_MS and the whole step is capped at
// INTENT_LLM_BUDGET_MS (default 2.5 s); after that SpeakPay answers "I didn't understand" instead of waiting.

export const LlmIntent = z.object({
  action: z.enum(["pay", "freeze", "unknown"]),
  merchant: z.enum(["clean", "shady", "none"]),
  max_price_sol: z.number().positive().nullable(),
});
export type LlmIntent = z.infer<typeof LlmIntent>;

export const SYSTEM = `You classify ONE spoken command for SpeakPay, a voice payment app on Solana Devnet.
The transcript may be in English, Yorùbá, Igbo, Spanish or French, and may contain misheard words.
Reply with JSON only: {"action": "pay"|"freeze"|"unknown", "merchant": "clean"|"shady"|"none", "max_price_sol": number|null}.
- "freeze": the user wants to stop, lock, block, pause or protect their money, vault, wallet, account or agent
  (e.g. "lock down my money", "stop all payments", "bloquea mi dinero", "gèlè owó mi").
- "pay": the user wants to check, buy, pay for or subscribe to a merchant's plan.
- otherwise "unknown". Never invent a payment.
merchant: "clean" = Dev3pack / Dev3pack Cloud / Starter Plan; "shady" = Shady Deals / the discount plan; else "none".
max_price_sol: the spoken upper price limit in SOL ("under 0.05 SOL" → 0.05), else null. If the limit is in
another currency (dollars, naira, euros), use null.`;

type Fetch = typeof fetch;

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** Pulls the first JSON object out of a model reply (some models wrap it in prose or ```json fences). */
export function parseModelJson(text: string): LlmIntent | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const r = LlmIntent.safeParse(JSON.parse(text.slice(start, end + 1)));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** One OpenAI-compatible chat-completions provider (Groq and NVIDIA NIM both speak this). */
export function openAiCompatible(opts: { baseUrl: string; apiKey: string; model: string; transcript: string; timeoutMs: number; fetchImpl?: Fetch }): Attempt<LlmIntent> {
  const doFetch = opts.fetchImpl ?? fetch;
  return async (signal) => {
    const res = await doFetch(`${opts.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: opts.model,
        temperature: 0,
        max_tokens: 120,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `Transcript: ${JSON.stringify(opts.transcript)}` },
        ],
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(opts.timeoutMs)]),
    });
    if (!res.ok) throw new Error(`${opts.model} ${res.status}`);
    const body = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = body.choices?.[0]?.message?.content;
    return typeof content === "string" ? parseModelJson(content) : null;
  };
}

function anthropicAttempt(apiKey: string, model: string, transcript: string, timeoutMs: number): Attempt<LlmIntent> {
  const client = new Anthropic({ apiKey, timeout: timeoutMs, maxRetries: 0 });
  return async (signal) => {
    const response = await client.messages.create(
      {
        model,
        max_tokens: 200,
        system: SYSTEM,
        messages: [{ role: "user", content: `Transcript: ${JSON.stringify(transcript)}` }],
      },
      { signal },
    );
    const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    return parseModelJson(text);
  };
}

export interface ProviderEnv {
  GROQ_API_KEY?: string;
  GROQ_INTENT_MODELS?: string;
  NVIDIA_API_KEY?: string;
  NVIDIA_INTENT_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  INTENT_LLM_MODEL?: string;
}

/** Ordered provider attempts from the environment. Providers without a key are skipped. */
export function buildAttempts(env: ProviderEnv, transcript: string, fetchImpl?: Fetch): { name: string; attempt: Attempt<LlmIntent> }[] {
  const out: { name: string; attempt: Attempt<LlmIntent> }[] = [];
  const groqKey = env.GROQ_API_KEY?.trim();
  if (groqKey) {
    const models = (env.GROQ_INTENT_MODELS?.trim() || "llama-3.3-70b-versatile,llama-3.1-8b-instant").split(",").map((m) => m.trim()).filter(Boolean);
    for (const model of models) {
      out.push({ name: `groq:${model}`, attempt: openAiCompatible({ baseUrl: "https://api.groq.com/openai/v1", apiKey: groqKey, model, transcript, timeoutMs: 1_500, fetchImpl }) });
    }
  }
  const nvidiaKey = env.NVIDIA_API_KEY?.trim();
  if (nvidiaKey) {
    const model = env.NVIDIA_INTENT_MODEL?.trim() || "meta/llama-3.3-70b-instruct";
    out.push({ name: `nvidia:${model}`, attempt: openAiCompatible({ baseUrl: "https://integrate.api.nvidia.com/v1", apiKey: nvidiaKey, model, transcript, timeoutMs: 2_000, fetchImpl }) });
  }
  const anthropicKey = env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    const model = env.INTENT_LLM_MODEL?.trim() || "claude-haiku-5-5";
    out.push({ name: `anthropic:${model}`, attempt: anthropicAttempt(anthropicKey, model, transcript, 2_000) });
  }
  return out;
}

export function toIntent(r: LlmIntent, appUrl: string): Intent | null {
  if (r.action === "freeze") return { action: "freeze" };
  if (r.action === "pay" && r.merchant !== "none") {
    return { action: "pay", merchant: r.merchant, target_url: merchantUrl(r.merchant, appUrl), max_price_sol: r.max_price_sol };
  }
  return null;
}

export type IntentSource = "grammar" | `llm:${string}`;

/** Grammar first (instant); the LLM chain only when the grammar doesn't understand. */
export async function resolveIntent(transcript: string, appUrl: string): Promise<{ intent: Intent; via: IntentSource; ms: number }> {
  const t0 = Date.now();
  const intent = parseIntent(transcript, appUrl);
  if (intent.action !== "unknown" || !flag("INTENT_LLM_ENABLED")) return { intent, via: "grammar", ms: Date.now() - t0 };

  const providers = buildAttempts(process.env as ProviderEnv, transcript);
  if (!providers.length) return { intent, via: "grammar", ms: Date.now() - t0 };

  const won = await firstUsable(
    providers.map((p) => p.attempt),
    { hedgeMs: num(process.env.INTENT_LLM_HEDGE_MS, 700), budgetMs: num(process.env.INTENT_LLM_BUDGET_MS, 2_500) },
  ).catch(() => null);
  const ms = Date.now() - t0;
  if (!won) {
    console.error(`intent LLM: no provider answered within ${ms} ms; using the grammar result`);
    return { intent, via: "grammar", ms };
  }
  const name = providers[won.index]!.name;
  return { intent: toIntent(won.value, appUrl) ?? intent, via: `llm:${name}`, ms };
}
