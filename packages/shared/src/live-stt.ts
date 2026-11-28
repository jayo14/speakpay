// ElevenLabs Scribe v2 Realtime, used ONLY for the live "words while you speak" preview
// (AGENTS.md §5.3). The payment always uses the REST transcript from /api/voice-command.
// Protocol taken from ElevenLabs' own SDK (@elevenlabs/client scribe).

export const LIVE_STT_MODEL_ID = "scribe_v2_realtime";
export const LIVE_STT_SAMPLE_RATE = 16_000;
/** Each single-use token's session closes after this many seconds (a command is at most 15 s). */
export const LIVE_STT_MAX_SESSION_SECS = 20;

/** Words SpeakPay cares about; also sent to the REST STT. */
export const STT_KEYTERMS = ["Solana", "Devnet", "SOL", "freeze", "vault", "SpeakPay", "Dev3pack", "Starter Plan", "Shady Deals"] as const;

/** wss URL for a realtime session. `token` is a single-use token from POST /api/stt-token. */
export function liveSttUrl(token: string, languageCode = "en"): string {
  const q = new URLSearchParams();
  q.append("model_id", LIVE_STT_MODEL_ID);
  q.append("token", token);
  q.append("audio_format", `pcm_${LIVE_STT_SAMPLE_RATE}`);
  q.append("commit_strategy", "vad");
  q.append("language_code", languageCode);
  for (const k of STT_KEYTERMS) q.append("keyterms", k);
  return `wss://api.elevenlabs.io/v1/speech-to-text/realtime?${q.toString()}`;
}

/** Client → server: one chunk of 16-bit little-endian mono PCM, base64. */
export function liveSttChunk(audioBase64: string): string {
  return JSON.stringify({ message_type: "input_audio_chunk", audio_base_64: audioBase64, commit: false, sample_rate: LIVE_STT_SAMPLE_RATE });
}

/** Firm words (committed) and the words still forming (partial). */
export interface LiveWords {
  firm: string;
  guess: string;
}

/** Fold one server message into the running preview. Unknown or error messages leave it unchanged. */
export function applyLiveSttMessage(words: LiveWords, raw: string): LiveWords {
  let msg: { message_type?: unknown; text?: unknown };
  try {
    msg = JSON.parse(raw) as typeof msg;
  } catch {
    return words;
  }
  const text = typeof msg.text === "string" ? msg.text.trim() : "";
  if (msg.message_type === "partial_transcript") return { firm: words.firm, guess: text };
  if (msg.message_type === "committed_transcript" || msg.message_type === "committed_transcript_with_timestamps") {
    return { firm: [words.firm, text].filter(Boolean).join(" "), guess: "" };
  }
  return words;
}
