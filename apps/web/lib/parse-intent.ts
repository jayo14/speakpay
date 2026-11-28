import "server-only";

import type { VoiceIntent } from "@speakpay/shared";
import { z } from "zod";

import { parseIntent as parseRegexIntent } from "./intent";

// Groq structured intent parser (openai/gpt-oss-20b, strict: true) with fast failover:
// 1) Groq primary (openai/gpt-oss-20b, strict json_schema)
// 2) Groq fallback (llama-3.3-70b-versatile, json_object)
// 3) NVIDIA Build NIM failover (if NVIDIA_NIM_API_KEY is set)
// 4) Emergency regex fallback (parseIntent) ONLY if keys are missing or all LLMs fail.

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const NVIDIA_NIM_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const PRIMARY_MODEL = "openai/gpt-oss-20b";
const FALLBACK_GROQ_MODEL = "llama-3.3-70b-versatile";
const LLM_TIMEOUT_MS = 5_000;

export const VOICE_INTENT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "action",
    "execute_payment",
    "target_url",
    "search_query",
    "item_name",
    "max_willing_sol",
    "reason",
  ],
  properties: {
    action: {
      type: "string",
      enum: ["PAY_URL", "SEARCH_AND_PAY", "FREEZE_VAULT", "UNSUPPORTED"],
    },
    execute_payment: { type: "boolean" },
    target_url: { type: ["string", "null"] },
    search_query: { type: ["string", "null"] },
    item_name: { type: ["string", "null"] },
    max_willing_sol: { type: ["number", "null"] },
    reason: { type: "string" },
  },
} as const;

const VoiceIntentSchema = z.object({
  action: z.enum(["PAY_URL", "SEARCH_AND_PAY", "FREEZE_VAULT", "UNSUPPORTED"]),
  execute_payment: z.boolean(),
  target_url: z.string().nullable(),
  search_query: z.string().nullable(),
  item_name: z.string().nullable(),
  max_willing_sol: z.number().nullable(),
  reason: z.string(),
});

function buildSystemPrompt(appBaseUrl: string): string {
  const base = appBaseUrl.replace(/\/+$/, "");
  return `You are the strict intent classification layer for SpeakPay, a voice-first Solana payment agent.
Classify the user's spoken transcript into the exact JSON schema. Return JSON only.

Rules:
1. Paraphrased Freeze Detection: Any urgent or explicit request to lock, freeze, pause, halt, disable, or kill the wallet, vault, money, or agent (even without the word "freeze", e.g., "Lock down my wallet immediately, I think the agent is acting weird" or "lock down my money") MUST return action: "FREEZE_VAULT", execute_payment: false.
2. Known Demo Shortcuts (Map Only When Clearly Referenced):
   - Dev3pack merchant / clean merchant -> target_url: "${base}/merchants/clean", action: "PAY_URL".
   - Shady Deals / shady merchant -> target_url: "${base}/merchants/shady", action: "PAY_URL".
3. Direct URLs: If the user explicitly provides a URL -> action: "PAY_URL", target_url: "<url>".
4. Unknown External Vendors: If the user references an external site, doc page, or vendor not in the two local demo routes -> action: "SEARCH_AND_PAY", target_url: null, and set a crisp web search_query (e.g., "Solana official developer checkout try-it page").
5. Check-Only vs. Execute Payment: Set execute_payment: true ONLY when the user asks to pay, buy, purchase, send, or settle the bill. Set execute_payment: false when they only ask to check, inspect, look up, or verify a price.
6. Numeric Normalization: Convert spoken numbers accurately (e.g., "less than point zero five Solana" -> max_willing_sol: 0.05). Never invent wallet addresses or URLs.
7. If the request is unrelated to paying, checking a merchant price, or freezing/locking the vault, return action: "UNSUPPORTED", execute_payment: false.`;
}

async function callChatCompletion(opts: {
  url: string;
  apiKey: string;
  model: string;
  system: string;
  transcript: string;
  strictSchema: boolean;
}): Promise<VoiceIntent> {
  const body: Record<string, unknown> = {
    model: opts.model,
    temperature: 0,
    messages: [
      { role: "system", content: opts.system },
      { role: "user", content: `Transcript: ${JSON.stringify(opts.transcript)}` },
    ],
    response_format: opts.strictSchema
      ? {
          type: "json_schema",
          json_schema: {
            name: "voice_intent",
            strict: true,
            schema: VOICE_INTENT_JSON_SCHEMA,
          },
        }
      : { type: "json_object" },
  };

  const res = await fetch(opts.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
  });

  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    throw new Error(`HTTP ${res.status}: ${detail}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("Empty completion content");
  }
  const parsed = VoiceIntentSchema.parse(JSON.parse(content));
  // Enforce invariant: FREEZE_VAULT and UNSUPPORTED never execute payment.
  if (parsed.action === "FREEZE_VAULT" || parsed.action === "UNSUPPORTED") {
    parsed.execute_payment = false;
  }
  return parsed;
}

function regexEmergencyFallback(transcript: string, appBaseUrl: string): VoiceIntent {
  const legacy = parseRegexIntent(transcript, appBaseUrl);
  if (legacy.action === "freeze") {
    return {
      action: "FREEZE_VAULT",
      execute_payment: false,
      target_url: null,
      search_query: null,
      item_name: null,
      max_willing_sol: null,
      reason: "Emergency regex fallback matched freeze command.",
    };
  }
  if (legacy.action === "pay") {
    const checkOnly = /\b(check|verify|inspect|look up)\b/i.test(transcript) && !/\b(pay|buy|purchase|subscribe|send|settle)\b/i.test(transcript);
    return {
      action: "PAY_URL",
      execute_payment: !checkOnly,
      target_url: legacy.target_url,
      search_query: null,
      item_name: null,
      max_willing_sol: legacy.max_price_sol,
      reason: "Emergency regex fallback matched known merchant.",
    };
  }
  return {
    action: "UNSUPPORTED",
    execute_payment: false,
    target_url: null,
    search_query: null,
    item_name: null,
    max_willing_sol: null,
    reason: "Emergency regex fallback could not classify transcript.",
  };
}

export interface ParsedIntentResult {
  intent: VoiceIntent;
  provider: string;
}

export async function parseVoiceIntent(transcript: string, appBaseUrl: string): Promise<ParsedIntentResult> {
  const system = buildSystemPrompt(appBaseUrl);
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const nimKey = process.env.NVIDIA_NIM_API_KEY?.trim();

  if (groqKey) {
    try {
      const intent = await callChatCompletion({
        url: GROQ_URL,
        apiKey: groqKey,
        model: process.env.GROQ_INTENT_MODEL?.trim() || PRIMARY_MODEL,
        system,
        transcript,
        strictSchema: true,
      });
      console.info(`[parse-intent] provider=groq:${PRIMARY_MODEL} action=${intent.action}`);
      return { intent, provider: `groq:${PRIMARY_MODEL}` };
    } catch (e) {
      console.warn(`[parse-intent] Groq primary (${PRIMARY_MODEL}) failed:`, e instanceof Error ? e.message : e);
    }

    try {
      const intent = await callChatCompletion({
        url: GROQ_URL,
        apiKey: groqKey,
        model: FALLBACK_GROQ_MODEL,
        system,
        transcript,
        strictSchema: false,
      });
      console.info(`[parse-intent] provider=groq:${FALLBACK_GROQ_MODEL} action=${intent.action}`);
      return { intent, provider: `groq:${FALLBACK_GROQ_MODEL}` };
    } catch (e) {
      console.warn(`[parse-intent] Groq fallback (${FALLBACK_GROQ_MODEL}) failed:`, e instanceof Error ? e.message : e);
    }
  } else {
    console.warn("[parse-intent] GROQ_API_KEY is missing; skipping Groq.");
  }

  if (nimKey) {
    const nimModel = process.env.NVIDIA_NIM_MODEL?.trim() || "meta/llama-3.3-70b-instruct";
    try {
      const intent = await callChatCompletion({
        url: NVIDIA_NIM_URL,
        apiKey: nimKey,
        model: nimModel,
        system,
        transcript,
        strictSchema: false,
      });
      console.info(`[parse-intent] provider=nvidia-nim:${nimModel} action=${intent.action}`);
      return { intent, provider: `nvidia-nim:${nimModel}` };
    } catch (e) {
      console.warn(`[parse-intent] NVIDIA NIM (${nimModel}) failed:`, e instanceof Error ? e.message : e);
    }
  }

  const fallback = regexEmergencyFallback(transcript, appBaseUrl);
  console.warn(`[parse-intent] provider=regex-fallback action=${fallback.action}`);
  return { intent: fallback, provider: "regex-fallback" };
}
