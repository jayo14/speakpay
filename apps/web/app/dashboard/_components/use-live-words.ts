"use client";

import { useCallback, useRef, useState } from "react";

// Live preview of the words you're saying, from the browser's built-in speech recognition
// (Chrome, Edge, Safari). Display only: the payment always uses the ElevenLabs transcript
// from /api/voice-command. Where the browser has no recogniser, the preview stays empty.

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  readonly isFinal: boolean;
  readonly 0: RecognitionAlternative;
}
interface RecognitionEvent {
  readonly resultIndex: number;
  readonly results: { readonly length: number; readonly [i: number]: RecognitionResult };
}
interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function liveWordsSupported() {
  return recognitionCtor() !== null;
}

/** `firm` = words the recogniser is sure about; `guess` = the words still forming. */
export function useLiveWords() {
  const rec = useRef<Recognition | null>(null);
  const [words, setWords] = useState({ firm: "", guess: "" });

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    setWords({ firm: "", guess: "" });
    if (!Ctor) return;
    try {
      const r = new Ctor();
      r.continuous = true;
      r.interimResults = true;
      r.lang = navigator.language || "en-US";
      r.onresult = (e) => {
        let firm = "";
        let guess = "";
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i]!;
          if (res.isFinal) firm += res[0].transcript;
          else guess += res[0].transcript;
        }
        setWords({ firm: firm.trim(), guess: guess.trim() });
      };
      r.onerror = () => undefined; // preview only; recording continues without it
      r.start();
      rec.current = r;
    } catch {
      rec.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    try {
      rec.current?.stop();
    } catch {
      // already stopped
    }
    rec.current = null;
  }, []);

  const clear = useCallback(() => setWords({ firm: "", guess: "" }), []);

  return { words, start, stop, clear };
}
