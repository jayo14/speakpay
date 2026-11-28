import { describe, expect, it } from "vitest";

import { applyLiveSttMessage, liveSttChunk, liveSttUrl } from "../src/live-stt";

describe("live STT preview", () => {
  it("builds the realtime URL with model, token, 16 kHz PCM and VAD", () => {
    const u = new URL(liveSttUrl("tok_123"));
    expect(u.origin + u.pathname).toBe("wss://api.elevenlabs.io/v1/speech-to-text/realtime");
    expect(u.searchParams.get("model_id")).toBe("scribe_v2_realtime");
    expect(u.searchParams.get("token")).toBe("tok_123");
    expect(u.searchParams.get("audio_format")).toBe("pcm_16000");
    expect(u.searchParams.get("commit_strategy")).toBe("vad");
    expect(u.searchParams.getAll("keyterms")).toContain("Dev3pack");
  });

  it("wraps audio as an input_audio_chunk", () => {
    expect(JSON.parse(liveSttChunk("AAA="))).toEqual({ message_type: "input_audio_chunk", audio_base_64: "AAA=", commit: false, sample_rate: 16000 });
  });

  it("shows partials as the forming words and appends commits to the firm words", () => {
    let w = { firm: "", guess: "" };
    w = applyLiveSttMessage(w, JSON.stringify({ message_type: "session_started" }));
    w = applyLiveSttMessage(w, JSON.stringify({ message_type: "partial_transcript", text: "pay dev" }));
    expect(w).toEqual({ firm: "", guess: "pay dev" });
    w = applyLiveSttMessage(w, JSON.stringify({ message_type: "committed_transcript", text: "Pay Dev3pack." }));
    expect(w).toEqual({ firm: "Pay Dev3pack.", guess: "" });
    w = applyLiveSttMessage(w, JSON.stringify({ message_type: "partial_transcript", text: "for the starter" }));
    w = applyLiveSttMessage(w, "not json");
    w = applyLiveSttMessage(w, JSON.stringify({ message_type: "auth_error", error: "bad token" }));
    expect(w).toEqual({ firm: "Pay Dev3pack.", guess: "for the starter" });
  });
});
