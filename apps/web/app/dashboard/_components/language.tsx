"use client";

import { useId } from "react";

import s from "../dashboard.module.css";
import { StepHead } from "./step-head";
import { LANGUAGE_KEY, useLocalSetting } from "./use-local-setting";

// Language preference. UI only for now: the choice is saved, but SpeakPay still speaks and listens in
// English until other languages ship (docs/IDEAS.md).
export const LANGUAGES = [
  { id: "en", name: "English", native: "Default", flag: "gb", ready: true },
  { id: "yo", name: "Yorùbá", native: "Èdè Yorùbá", flag: "ng", ready: false },
  { id: "ig", name: "Igbo", native: "Asụsụ Igbo", flag: "ng", ready: false },
  { id: "es", name: "Spanish", native: "Español", flag: "es", ready: false },
  { id: "fr", name: "French", native: "Français", flag: "fr", ready: false },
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
  return (
    <div aria-label="Language" className={s.stack} role="radiogroup" style={{ gap: 10 }}>
      {LANGUAGES.map((l) => (
        <button
          aria-checked={value === l.id}
          className={`${s.preset} ${value === l.id ? s.presetActive : ""}`}
          key={l.id}
          onClick={() => onChange(l.id)}
          role="radio"
          style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between" }}
          type="button"
        >
          <span style={{ alignItems: "center", display: "flex", gap: 14 }}>
            <Flag id={l.flag} />
            <span>
              <span className={s.presetName} style={{ display: "block" }}>
                {l.name}
              </span>
              <span className={`${s.muted} ${s.small}`}>{l.native}</span>
            </span>
          </span>
          {l.ready ? null : <span className={s.status}>Coming soon</span>}
        </button>
      ))}
    </div>
  );
}

export function LanguageNote({ value }: { value: string }) {
  const l = LANGUAGES.find((x) => x.id === value);
  if (!l || l.ready) return null;
  return (
    <p className={`${s.muted} ${s.small}`}>
      Saved. SpeakPay will switch to {l.name} when it&apos;s ready; until then it speaks and listens in English.
    </p>
  );
}

/** Setup step 1: pick a language (before connecting a wallet). */
export function LanguageStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [lang, setLang] = useLocalSetting(LANGUAGE_KEY, "");
  const value = lang || "en";
  return (
    <div className={s.content}>
      <StepHead onBack={onBack} step={1} />
      <div>
        <h1 className={s.h1}>Choose your language</h1>
        <p className={s.lead}>You can change it any time in Settings.</p>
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
        Continue
      </button>
    </div>
  );
}
