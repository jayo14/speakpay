"use client";

import { getStrings } from "@speakpay/shared";
import { useId } from "react";

import s from "../dashboard.module.css";
import { StepHead } from "./step-head";
import { LANGUAGE_KEY, useLocalSetting } from "./use-local-setting";

// Language preference for accessibility: passed to ElevenLabs STT/TTS and response localization.
export const LANGUAGES = [
  { id: "en", name: "English", native: "Default", flag: "gb", ready: true },
  { id: "yo", name: "Yorùbá", native: "Èdè Yorùbá", flag: "ng", ready: true },
  { id: "ig", name: "Igbo", native: "Asụsụ Igbo", flag: "ng", ready: true },
  { id: "es", name: "Spanish", native: "Español", flag: "es", ready: true },
  { id: "fr", name: "French", native: "Français", flag: "fr", ready: true },
] as const;

type FlagId = (typeof LANGUAGES)[number]["flag"];

/** Small vector flags (emoji flags don't render on Windows). Yorùbá and Igbo use Nigeria's flag. */
export function Flag({ id, size = 30 }: { id: FlagId; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const h = Math.round((size * 2) / 3);
  const frame = { borderRadius: 5, boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.12)", display: "block", flex: "none", overflow: "hidden" } as const;
  if (id === "gb") {
    return (
      <svg aria-hidden height={h} preserveAspectRatio="xMidYMid slice" style={frame} viewBox="0 0 60 30" width={size}>
        <clipPath id={`t${uid}`}>
          <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
        </clipPath>
        <rect fill="#012169" height="30" width="60" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
        <path clipPath={`url(#t${uid})`} d="M0,0 L60,30 M60,0 L0,30" stroke="#C8102E" strokeWidth="4" />
        <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
      </svg>
    );
  }
  const stripes: Record<Exclude<FlagId, "gb">, { dir: "v" | "h"; colors: string[]; weights: number[] }> = {
    ng: { dir: "v", colors: ["#008751", "#FFFFFF", "#008751"], weights: [1, 1, 1] },
    fr: { dir: "v", colors: ["#002654", "#FFFFFF", "#CE1126"], weights: [1, 1, 1] },
    es: { dir: "h", colors: ["#AA151B", "#F1BF00", "#AA151B"], weights: [1, 2, 1] },
  };
  const f = stripes[id];
  const total = f.weights.reduce((a, b) => a + b, 0);
  const span = f.dir === "v" ? 120 : 80;
  const starts = f.weights.map((_, i) => (span * f.weights.slice(0, i).reduce((a, b) => a + b, 0)) / total);
  return (
    <svg aria-hidden height={h} preserveAspectRatio="none" style={frame} viewBox="0 0 120 80" width={size}>
      {f.colors.map((c, i) => {
        const len = (span * f.weights[i]!) / total;
        return f.dir === "v" ? <rect fill={c} height="80" key={i} width={len} x={starts[i]} /> : <rect fill={c} height={len} key={i} width="120" y={starts[i]} />;
      })}
    </svg>
  );
}

export function LanguageChoices({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const current = LANGUAGES.find((l) => l.id === value) ?? LANGUAGES[0];
  return (
    <div style={{ alignItems: "center", display: "flex", gap: 10, width: "100%" }}>
      <Flag id={current.flag} size={28} />
      <select
        aria-label="Language"
        className={s.input}
        onChange={(e) => onChange(e.target.value)}
        style={{ cursor: "pointer", flex: 1 }}
        value={current.id}
      >
        {LANGUAGES.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name} ({l.native})
          </option>
        ))}
      </select>
    </div>
  );
}

export function LanguageNote({ value }: { value: string }) {
  const l = LANGUAGES.find((x) => x.id === value);
  if (!l || l.id === "en") return null;
  return (
    <p className={`${s.muted} ${s.small}`}>
      SpeakPay will listen and reply with spoken {l.name} accessibility support.
    </p>
  );
}

/** Setup step 1: pick a language (before connecting a wallet). */
export function LanguageStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [lang, setLang] = useLocalSetting(LANGUAGE_KEY, "");
  const value = lang || "en";
  const t = getStrings(value).onboarding;
  return (
    <div className={s.content}>
      <StepHead onBack={onBack} step={1} />
      <div>
        <h1 className={s.h1}>{t.chooseLanguage}</h1>
        <p className={s.lead}>{t.languageSub}</p>
      </div>
      <LanguageChoices onChange={setLang} value={value} />
      <LanguageNote value={value} />
      <button
        className={s.btn}
        onClick={() => {
          setLang(value);
          onDone();
        }}
        type="button"
      >
        {t.continueBtn}
      </button>
    </div>
  );
}
