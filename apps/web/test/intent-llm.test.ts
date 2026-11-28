import { describe, expect, it } from "vitest";

import { buildAttempts, parseModelJson, toIntent } from "../lib/intent-llm";
import { firstUsable, type Attempt } from "../lib/llm-race";

const APP = "https://speakpay.vercel.app";
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      rej(new Error("aborted"));
    });
  });
const after = <T>(ms: number, v: T | null, seen?: string[], name?: string): Attempt<T> => async (signal) => {
  if (name) seen?.push(name);
  await wait(ms, signal);
  return v;
};
const failing = <T>(seen?: string[], name?: string): Attempt<T> => async () => {
  if (name) seen?.push(name);
  throw new Error("provider down");
};

describe("firstUsable (failover + hedging)", () => {
  it("takes the primary when it answers quickly, without starting the backup", async () => {
    const seen: string[] = [];
    const r = await firstUsable([after(20, "groq", seen, "a"), after(10, "nim", seen, "b")], { hedgeMs: 200, budgetMs: 1000 });
    expect(r).toEqual({ value: "groq", index: 0 });
    expect(seen).toEqual(["a"]);
  });

  it("fails over immediately when the primary errors", async () => {
    const t0 = Date.now();
    const r = await firstUsable([failing<string>(), after(20, "nim")], { hedgeMs: 500, budgetMs: 1000 });
    expect(r).toEqual({ value: "nim", index: 1 });
    expect(Date.now() - t0).toBeLessThan(300);
  });

  it("hedges a slow primary: the backup starts and the faster answer wins", async () => {
    const t0 = Date.now();
    const r = await firstUsable([after(900, "slow"), after(30, "fast")], { hedgeMs: 100, budgetMs: 2000 });
    expect(r).toEqual({ value: "fast", index: 1 });
    expect(Date.now() - t0).toBeLessThan(400);
  });

  it("gives up at the time budget instead of waiting", async () => {
    const t0 = Date.now();
    const r = await firstUsable([after(2000, "late"), after(2000, "later")], { hedgeMs: 50, budgetMs: 200 });
    expect(r).toBeNull();
    expect(Date.now() - t0).toBeLessThan(400);
  });

  it("returns null when every provider fails or answers nothing usable", async () => {
    expect(await firstUsable([failing<string>(), after(5, null)], { hedgeMs: 50, budgetMs: 500 })).toBeNull();
  });
});

describe("model replies", () => {
  it("accepts strict JSON and JSON wrapped in prose or fences", () => {
    expect(parseModelJson('{"action":"freeze","merchant":"none","max_price_sol":null}')).toEqual({ action: "freeze", merchant: "none", max_price_sol: null });
    expect(parseModelJson('Sure!\n```json\n{"action":"pay","merchant":"clean","max_price_sol":0.05}\n```')).toMatchObject({ action: "pay", max_price_sol: 0.05 });
  });

  it("rejects anything outside the schema (no invented merchants or URLs)", () => {
    expect(parseModelJson('{"action":"pay","merchant":"https://evil.example","max_price_sol":1}')).toBeNull();
    expect(parseModelJson('{"action":"send_all","merchant":"none","max_price_sol":null}')).toBeNull();
    expect(parseModelJson("no json here")).toBeNull();
  });

  it("maps model output to an intent; URLs always come from our registry", () => {
    expect(toIntent({ action: "freeze", merchant: "none", max_price_sol: null }, APP)).toEqual({ action: "freeze" });
    expect(toIntent({ action: "pay", merchant: "clean", max_price_sol: 0.05 }, APP)).toEqual({
      action: "pay",
      merchant: "clean",
      target_url: `${APP}/merchants/clean`,
      max_price_sol: 0.05,
    });
    expect(toIntent({ action: "pay", merchant: "none", max_price_sol: null }, APP)).toBeNull();
  });
});

describe("providers", () => {
  it("orders Groq models, then NVIDIA NIM, then Anthropic, skipping ones without a key", () => {
    const names = (env: Parameters<typeof buildAttempts>[0]) => buildAttempts(env, "x").map((p) => p.name);
    expect(names({ GROQ_API_KEY: "g", NVIDIA_API_KEY: "n" })).toEqual([
      "groq:llama-3.3-70b-versatile",
      "groq:llama-3.1-8b-instant",
      "nvidia:meta/llama-3.3-70b-instruct",
    ]);
    expect(names({ NVIDIA_API_KEY: "n", NVIDIA_INTENT_MODEL: "meta/llama-3.1-8b-instruct" })).toEqual(["nvidia:meta/llama-3.1-8b-instruct"]);
    expect(names({})).toEqual([]);
  });

  it("sends the transcript only, in OpenAI chat format, and reads the JSON answer", async () => {
    const sent: { url: string; body: Record<string, unknown>; auth: string }[] = [];
    const transport = (async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)), auth: new Headers(init.headers).get("authorization") ?? "" });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"action":"freeze","merchant":"none","max_price_sol":null}' } }] }));
    }) as typeof fetch;
    const [groq] = buildAttempts({ GROQ_API_KEY: "gk", GROQ_INTENT_MODELS: "llama-3.1-8b-instant" }, "lock down my money", transport);
    const r = await groq!.attempt(new AbortController().signal);
    expect(r).toEqual({ action: "freeze", merchant: "none", max_price_sol: null });
    expect(sent[0]!.url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(sent[0]!.auth).toBe("Bearer gk");
    expect(sent[0]!.body).toMatchObject({ model: "llama-3.1-8b-instant", temperature: 0, response_format: { type: "json_object" } });
    const messages = sent[0]!.body.messages as { role: string; content: string }[];
    expect(messages[1]!.content).toBe('Transcript: "lock down my money"');
  });

  it("treats an HTTP error as a failure so the chain moves on", async () => {
    const transport = (async () => new Response("rate limited", { status: 429 })) as typeof fetch;
    const [nim] = buildAttempts({ NVIDIA_API_KEY: "nk" }, "x", transport);
    await expect(nim!.attempt(new AbortController().signal)).rejects.toThrow("429");
  });
});
