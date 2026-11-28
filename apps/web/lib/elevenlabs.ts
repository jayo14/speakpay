import "server-only";

import { LIVE_STT_MAX_SESSION_SECS, STT_KEYTERMS } from "@speakpay/shared";

import { requireEnv } from "./env";

// ElevenLabs REST for payments and TTS (PRD §5.1/§5.2, AGENTS.md §5.3). The only realtime use is the
// live-words preview: the server mints a single-use token and the client opens the WebSocket itself.

const BASE = "https://api.elevenlabs.io/v1";

export { STT_KEYTERMS };

export class ElevenLabsError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ElevenLabsError";
  }
}

const SUPPORTED_LANGUAGES = new Set(["en", "yo", "ig", "es", "fr"]);

/** POST /v1/speech-to-text (multipart). Returns the exact transcript text. */
export async function transcribe(audio: Blob, filename: string, language?: string): Promise<string> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model_id", requireEnv("ELEVENLABS_STT_MODEL_ID")); // default scribe_v3
  const lang = language && SUPPORTED_LANGUAGES.has(language) ? language : "en";
  // Scribe v3 supports ISO-639 codes; pass 'en' when English, or omit to auto-detect Yorùbá/Igbo/etc. if needed.
  if (lang === "en" || lang === "es" || lang === "fr") {
    form.append("language_code", lang);
  }
  for (const term of STT_KEYTERMS) form.append("keyterms", term);

  let res: Response;
  try {
    res = await fetch(`${BASE}/speech-to-text`, {
      method: "POST",
      headers: { "xi-api-key": requireEnv("ELEVENLABS_API_KEY") },
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new ElevenLabsError(timedOut ? "STT_TIMEOUT" : "STT_NETWORK", "Speech-to-text request failed");
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new ElevenLabsError(`STT_${res.status}`, `ElevenLabs STT ${res.status}: ${detail}`);
  }
  const body = (await res.json()) as { text?: unknown };
  return typeof body.text === "string" ? body.text.trim() : "";
}

const LANG_NAMES: Record<string, string> = {
  yo: "Yorùbá",
  ig: "Igbo",
  es: "Spanish",
  fr: "French",
};

/** Translates short spoken verdicts for accessibility when language !== "en" (0ms overhead for English). */
export async function localizeSpeech(text: string, language?: string): Promise<string> {
  if (!language || language === "en" || !(language in LANG_NAMES)) return text;
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) return text;
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        temperature: 0,
        messages: [
          {
            role: "system",
            content: `Translate the following short voice-assistant payment status into natural ${LANG_NAMES[language]}. Keep numbers, SOL/USDC amounts, and brand names exact. Output ONLY the translated sentence.`,
          },
          { role: "user", content: text },
        ],
      }),
      signal: AbortSignal.timeout(2_500),
    });
    if (!res.ok) return text;
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string | null } }> };
    const out = data.choices?.[0]?.message?.content?.trim();
    return out || text;
  } catch {
    return text;
  }
}

/**
 * POST /v1/text-to-speech/{voice_id}. Returns base64 MP3, or null on any failure:
 * TTS never fails a run (PRD §5.2) — clients show the text instead.
 */
export async function speak(text: string, language?: string): Promise<string | null> {
  try {
    const voice = encodeURIComponent(requireEnv("ELEVENLABS_VOICE_ID"));
    const body: Record<string, unknown> = {
      text,
      model_id: requireEnv("ELEVENLABS_TTS_MODEL_ID"), // default eleven_flash_v2_5
    };
    if (language && (language === "es" || language === "fr" || language === "en")) {
      body.language_code = language;
    }
    const res = await fetch(`${BASE}/text-to-speech/${voice}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: {
        "xi-api-key": requireEnv("ELEVENLABS_API_KEY"),
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error(`ElevenLabs TTS ${res.status}`);
      return null;
    }
    return Buffer.from(await res.arrayBuffer()).toString("base64");
  } catch (e) {
    console.error("ElevenLabs TTS failed:", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * POST /v1/single-use-token/realtime_scribe. A token that opens one realtime STT session (live words
 * preview). Expires after 15 minutes if unused; the session itself closes after LIVE_STT_MAX_SESSION_SECS.
 */
export async function createLiveSttToken(): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/single-use-token/realtime_scribe`, {
      method: "POST",
      headers: { "xi-api-key": requireEnv("ELEVENLABS_API_KEY"), "Content-Type": "application/json" },
      body: JSON.stringify({ max_session_duration_seconds: LIVE_STT_MAX_SESSION_SECS }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new ElevenLabsError(timedOut ? "STT_TOKEN_TIMEOUT" : "STT_TOKEN_NETWORK", "Live STT token request failed");
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new ElevenLabsError(`STT_TOKEN_${res.status}`, `ElevenLabs single-use token ${res.status}: ${detail}`);
  }
  const body = (await res.json()) as { token?: unknown };
  if (typeof body.token !== "string" || !body.token) throw new ElevenLabsError("STT_TOKEN_EMPTY", "ElevenLabs returned no token");
  return body.token;
}
