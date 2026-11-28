import "server-only";

import type { ScrapedPayment } from "@speakpay/shared";

import { requireEnv } from "./env";

// Firecrawl /v2/scrape with the prompt-injection guard (PRD §5.3, AGENTS.md §5.3).
// Never /v1, never jsonOptions, never /crawl|/extract|/agent in this path.

export const FIRECRAWL_SCRAPE_URL = "https://api.firecrawl.dev/v2/scrape";
export const FIRECRAWL_SEARCH_URL = "https://api.firecrawl.dev/v2/search";
export const INJECTION_CODE = "SCRAPE_PROMPT_INJECTION_DETECTED";

const field = (description: string, type: "string" | "number") => ({ type: [type, "null"], description });

export const PAYMENT_SCHEMA = {
  type: "object",
  properties: {
    vendor_name: field("Merchant name. Null if not found.", "string"),
    item_name: field("Item or plan name. Null if not found.", "string"),
    price_amount: field("Exact numeric price shown on page. Null if not found.", "number"),
    price_currency: field("Currency code or symbol on page, e.g. SOL, USDC, USD. Null if not found.", "string"),
    price_sol: field("Price in SOL ONLY if priced directly in SOL; null if priced in another currency.", "number"),
    recipient_wallet: field("Solana Base58 wallet address if shown on page. Null if not found.", "string"),
    terms_summary: field("One-sentence billing summary. Null if not found.", "string"),
  },
  required: [
    "vendor_name",
    "item_name",
    "price_amount",
    "price_currency",
    "price_sol",
    "recipient_wallet",
    "terms_summary",
  ],
} as const;

export function scrapeRequestBody(url: string) {
  return {
    url,
    checkPromptInjection: true, // TOP-LEVEL: 403 + SCRAPE_PROMPT_INJECTION_DETECTED on poisoned pages
    maxAge: 0, // always a fresh live scrape (PRD D14)
    timeout: 20_000,
    formats: [
      {
        type: "json",
        prompt: "Extract vendor payment details exactly as shown. Do not guess.",
        schema: PAYMENT_SCHEMA,
      },
    ],
  };
}

export type ScrapeOutcome =
  | { kind: "ok"; data: ScrapedPayment; raw: Record<string, unknown> }
  | { kind: "injection"; raw: unknown }
  | { kind: "error"; code: string; raw: unknown };

const REQUIRED_PAYMENT_KEYS = ["vendor_name", "item_name", "price_sol", "recipient_wallet", "terms_summary"] as const;

function asPayment(json: unknown): ScrapedPayment | null {
  if (!json || typeof json !== "object") return null;
  const o = json as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const item = str(o.item_name);
  const plan = str(o.plan_name);
  return {
    vendor_name: str(o.vendor_name),
    item_name: item ?? plan,
    plan_name: plan ?? item,
    price_amount: num(o.price_amount) ?? num(o.price_sol),
    price_currency: str(o.price_currency) ?? (num(o.price_sol) !== null ? "SOL" : null),
    price_sol: num(o.price_sol),
    recipient_wallet: str(o.recipient_wallet),
    terms_summary: str(o.terms_summary),
  };
}

/** Pure classification of a Firecrawl HTTP response (unit-tested). */
export function classifyScrape(status: number, body: unknown): ScrapeOutcome {
  if (status === 403 && JSON.stringify(body ?? "").includes(INJECTION_CODE)) {
    return { kind: "injection", raw: body };
  }
  if (status !== 200) return { kind: "error", code: `FIRECRAWL_${status}`, raw: body };
  const b = body as { success?: boolean; data?: { json?: unknown } } | null;
  if (!b || b.success === false) return { kind: "error", code: "FIRECRAWL_UNSUCCESSFUL", raw: body };
  const data = asPayment(b.data?.json);
  if (!data) return { kind: "error", code: "FIRECRAWL_NO_JSON", raw: body };
  return { kind: "ok", data, raw: b.data!.json as Record<string, unknown> };
}

export function missingFields(d: ScrapedPayment): string[] {
  return REQUIRED_PAYMENT_KEYS.filter((k) => d[k] === null);
}

export type SearchOutcome =
  | { kind: "found"; url: string; title: string | null }
  | { kind: "not_found" }
  | { kind: "error"; code: string };

interface FirecrawlSearchItem {
  url?: unknown;
  title?: unknown;
}

/** POST https://api.firecrawl.dev/v2/search — discovers a live merchant/checkout URL. */
export async function findMerchantUrl(searchQuery: string): Promise<SearchOutcome> {
  let res: Response;
  try {
    res = await fetch(FIRECRAWL_SEARCH_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${requireEnv("FIRECRAWL_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: searchQuery,
        limit: 3,
        sources: ["web"],
      }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return { kind: "error", code: timedOut ? "FIRECRAWL_SEARCH_TIMEOUT" : "FIRECRAWL_SEARCH_NETWORK" };
  }
  if (!res.ok) return { kind: "error", code: `FIRECRAWL_SEARCH_${res.status}` };

  let body: { data?: { web?: FirecrawlSearchItem[] }; web?: FirecrawlSearchItem[] } | null = null;
  try {
    body = (await res.json()) as { data?: { web?: FirecrawlSearchItem[] }; web?: FirecrawlSearchItem[] };
  } catch {
    return { kind: "error", code: "FIRECRAWL_SEARCH_INVALID_JSON" };
  }

  const webResults = (body?.data?.web ?? body?.web ?? []).filter(
    (item): item is { url: string; title?: unknown } => typeof item?.url === "string" && item.url.startsWith("http"),
  );
  if (webResults.length === 0) return { kind: "not_found" };

  // Prefer the result whose URL/title matches specific query tokens (e.g. "checkout", "try-it", "solana.com").
  const tokens = searchQuery
    .toLowerCase()
    .split(/[^a-z0-9.-]+/)
    .filter((t) => t.length >= 3);
  let best = webResults[0]!;
  let bestScore = -1;
  for (const r of webResults) {
    const hay = `${r.url} ${typeof r.title === "string" ? r.title : ""}`.toLowerCase();
    const score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return { kind: "found", url: best.url, title: typeof best.title === "string" ? best.title : null };
}

export async function scrapeMerchant(url: string): Promise<ScrapeOutcome> {
  let res: Response;
  try {
    res = await fetch(FIRECRAWL_SCRAPE_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${requireEnv("FIRECRAWL_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(scrapeRequestBody(url)),
      signal: AbortSignal.timeout(25_000),
      cache: "no-store",
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return { kind: "error", code: timedOut ? "FIRECRAWL_TIMEOUT" : "FIRECRAWL_NETWORK", raw: null };
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return classifyScrape(res.status, body);
}
