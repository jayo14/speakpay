"use client";

import s from "../dashboard.module.css";
import { StepHead } from "./step-head";
import { LANGUAGE_KEY, useLocalSetting } from "./use-local-setting";

// Language preference. UI only for now: the choice is saved, but SpeakPay still speaks and listens in
// English until Yorùbá support ships (docs/IDEAS.md).
export const LANGUAGES = [
  { id: "en", name: "English", native: "Default", ready: true },
  { id: "yo", name: "Yorùbá", native: "Èdè Yorùbá", ready: false },
] as const;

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
          <span>
            <span className={s.presetName} style={{ display: "block" }}>
              {l.name}
            </span>
            <span className={`${s.muted} ${s.small}`}>{l.native}</span>
          </span>
          {l.ready ? null : <span className={s.status}>Coming soon</span>}
        </button>
      ))}
    </div>
  );
}

export function LanguageNote({ value }: { value: string }) {
  if (value !== "yo") return null;
  return <p className={`${s.muted} ${s.small}`}>Saved. SpeakPay will switch to Yorùbá when it&apos;s ready; until then it speaks and listens in English.</p>;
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
