"use client";

import { applyLiveSttMessage, LIVE_STT_SAMPLE_RATE, liveSttChunk, liveSttUrl, type LiveWords, type SttTokenResponse } from "@speakpay/shared";
import { useCallback, useRef, useState } from "react";

import { apiPost } from "@/lib/client/api";

// Live preview of the words you're saying, from ElevenLabs Scribe v2 Realtime — the same company
// as the payment transcript. The server mints a single-use token (POST /api/stt-token); the browser
// streams 16 kHz PCM to ElevenLabs over a WebSocket. Display only: the payment always uses the REST
// transcript from /api/voice-command. If anything here fails, recording carries on without a preview.

// AudioWorklet: downsample the mic to 16 kHz mono and post ~100 ms chunks of 16-bit PCM.
const WORKLET = `
class SpeakPayPcm extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / ${LIVE_STT_SAMPLE_RATE}; this.pos = 0; this.out = []; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    while (this.pos < ch.length) {
      const i = Math.floor(this.pos), f = this.pos - i;
      const a = ch[i], b = i + 1 < ch.length ? ch[i + 1] : a;
      const v = Math.max(-1, Math.min(1, a + (b - a) * f));
      this.out.push(v < 0 ? v * 0x8000 : v * 0x7fff);
      this.pos += this.ratio;
    }
    this.pos -= ch.length;
    if (this.out.length >= ${LIVE_STT_SAMPLE_RATE / 10}) {
      const pcm = Int16Array.from(this.out); this.out = [];
      this.port.postMessage(pcm.buffer, [pcm.buffer]);
    }
    return true;
  }
}
registerProcessor("speakpay-pcm", SpeakPayPcm);
`;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function liveWordsSupported() {
  return typeof window !== "undefined" && typeof AudioWorkletNode !== "undefined" && typeof WebSocket !== "undefined";
}

/** `firm` = words ElevenLabs has committed; `guess` = the words still forming. */
export function useLiveWords(vaultPda: string, owner: string, languageCode = "en") {
  const session = useRef<{ ws: WebSocket | null; ctx: AudioContext; queue: string[]; closed: boolean } | null>(null);
  const [words, setWords] = useState<LiveWords>({ firm: "", guess: "" });

  const stop = useCallback(() => {
    const s = session.current;
    session.current = null;
    if (!s) return;
    s.closed = true;
    void s.ctx.close().catch(() => undefined);
    try {
      s.ws?.close();
    } catch {
      // already closed
    }
  }, []);

  const start = useCallback(
    async (stream: MediaStream) => {
      stop();
      setWords({ firm: "", guess: "" });
      if (!liveWordsSupported()) return;
      const ctx = new AudioContext();
      const s: { ws: WebSocket | null; ctx: AudioContext; queue: string[]; closed: boolean } = { ws: null, ctx, queue: [], closed: false };
      session.current = s;
      try {
        // Capture first so no words are lost while the token and socket are on their way.
        const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
        await ctx.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        const node = new AudioWorkletNode(ctx, "speakpay-pcm");
        node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
          const msg = liveSttChunk(toBase64(e.data));
          if (s.ws?.readyState === WebSocket.OPEN) s.ws.send(msg);
          else if (s.queue.length < 100) s.queue.push(msg);
        };
        ctx.createMediaStreamSource(stream).connect(node);

        const { token } = await apiPost<SttTokenResponse>("/api/stt-token", { vault_pda: vaultPda, owner_pubkey: owner });
        if (s.closed) return;
        const ws = new WebSocket(liveSttUrl(token, languageCode));
        s.ws = ws;
        ws.onopen = () => {
          for (const m of s.queue.splice(0)) ws.send(m);
        };
        ws.onmessage = (e) => {
          if (!s.closed && typeof e.data === "string") setWords((w) => applyLiveSttMessage(w, e.data as string));
        };
      } catch {
        // Preview only: the recording and payment are unaffected.
      }
    },
    [stop, vaultPda, owner, languageCode],
  );

  const clear = useCallback(() => setWords({ firm: "", guess: "" }), []);

  return { words, start, stop, clear };
}
