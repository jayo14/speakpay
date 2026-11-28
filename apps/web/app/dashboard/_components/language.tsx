"use client";

import { LANGUAGES, languageInfo, translate, type LanguageCode, type LanguageInfo, type MessageKey } from "@speakpay/shared";
import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import s from "../dashboard.module.css";
import { StepHead } from "./step-head";
import { LANGUAGE_KEY, useLocalSetting } from "./use-local-setting";

/** The app language (saved on this device) and a translator for it. Also sets <html lang>. */
export function useLang() {
  const [raw, setRaw] = useLocalSetting(LANGUAGE_KEY, "en");
  const info = languageInfo(raw);
  useEffect(() => {
    document.documentElement.lang = info.code;
  }, [info.code]);
  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(info.code, key, vars), [info.code]);
  return { lang: info.code, info, t, setLang: setRaw };
}

/** Small vector flags (emoji flags don't render on Windows). Yorùbá and Igbo use Nigeria's flag. */
export function Flag({ id, size = 26 }: { id: LanguageInfo["flag"]; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const h = Math.round((size * 2) / 3);
  const frame = { borderRadius: 4, boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.12)", display: "block", flex: "none", overflow: "hidden" } as const;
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
  const stripes = {
    ng: { dir: "v", colors: ["#008751", "#FFFFFF", "#008751"], weights: [1, 1, 1] },
    fr: { dir: "v", colors: ["#002654", "#FFFFFF", "#CE1126"], weights: [1, 1, 1] },
    es: { dir: "h", colors: ["#AA151B", "#F1BF00", "#AA151B"], weights: [1, 2, 1] },
  }[id];
  const total = stripes.weights.reduce((a, b) => a + b, 0);
  const span = stripes.dir === "v" ? 120 : 80;
  const starts = stripes.weights.map((_, i) => (span * stripes.weights.slice(0, i).reduce((a, b) => a + b, 0)) / total);
  return (
    <svg aria-hidden height={h} preserveAspectRatio="none" style={frame} viewBox="0 0 120 80" width={size}>
      {stripes.colors.map((c, i) => {
        const len = (span * stripes.weights[i]!) / total;
        return stripes.dir === "v" ? <rect fill={c} height="80" key={i} width={len} x={starts[i]} /> : <rect fill={c} height={len} key={i} width="120" y={starts[i]} />;
      })}
    </svg>
  );
}

/**
 * Language dropdown: a button showing the current language, opening a list of all five.
 * Keyboard: Enter/Space/↓ opens, ↑/↓ move, Enter selects, Esc closes, Home/End jump.
 */
export function LanguageSelect({ value, onChange, label }: { value: LanguageCode; onChange: (code: LanguageCode) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(() => Math.max(0, LANGUAGES.findIndex((l) => l.code === value)));
  const listId = useId();
  const btn = useRef<HTMLButtonElement | null>(null);
  const list = useRef<HTMLUListElement | null>(null);
  const current = languageInfo(value);

  useEffect(() => {
    if (open) list.current?.focus();
  }, [open]);

  const choose = (i: number) => {
    onChange(LANGUAGES[i]!.code);
    setOpen(false);
    btn.current?.focus();
  };
  const openList = () => {
    setActive(Math.max(0, LANGUAGES.findIndex((l) => l.code === value)));
    setOpen(true);
  };

  return (
    <div className={s.select}>
      <button
        aria-controls={listId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${label}: ${current.native}`}
        className={s.selectBtn}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            openList();
          }
        }}
        ref={btn}
        type="button"
      >
        <Flag id={current.flag} />
        <span style={{ flex: 1, textAlign: "left" }}>
          <strong>{current.native}</strong>
          {current.native !== current.name ? <span className={s.muted}> · {current.name}</span> : null}
        </span>
        <ChevronDown aria-hidden size={18} strokeWidth={2.25} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 200ms" }} />
      </button>
      {open ? (
        <>
          <div aria-hidden className={s.railScrim} onClick={() => setOpen(false)} />
          <ul
            aria-activedescendant={`${listId}-${active}`}
            aria-label={label}
            className={s.selectList}
            id={listId}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") setActive((a) => Math.min(LANGUAGES.length - 1, a + 1));
              else if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1));
              else if (e.key === "Home") setActive(0);
              else if (e.key === "End") setActive(LANGUAGES.length - 1);
              else if (e.key === "Enter" || e.key === " ") choose(active);
              else if (e.key === "Escape" || e.key === "Tab") {
                setOpen(false);
                btn.current?.focus();
                return;
              } else return;
              e.preventDefault();
            }}
            ref={list}
            role="listbox"
            tabIndex={-1}
          >
            {LANGUAGES.map((l, i) => (
              <li
                aria-selected={l.code === value}
                className={`${s.selectOption} ${i === active ? s.selectOptionActive : ""}`}
                id={`${listId}-${i}`}
                key={l.code}
                onClick={() => choose(i)}
                onMouseEnter={() => setActive(i)}
                role="option"
              >
                <Flag id={l.flag} />
                <span style={{ flex: 1 }}>
                  <strong>{l.native}</strong>
                  {l.native !== l.name ? <span className={s.muted}> · {l.name}</span> : null}
                </span>
                {l.code === value ? <Check aria-hidden size={18} strokeWidth={2.5} /> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/** What changes with the language, in that language. */
export function LanguageNote({ lang }: { lang: LanguageCode }) {
  const info = languageInfo(lang);
  if (lang === "en") return null;
  return (
    <p className={`${s.muted} ${s.small}`}>
      {translate(lang, "lang.partial")}
      {info.spoken ? "" : ` ${translate(lang, "lang.spokenEnglish")}`}
    </p>
  );
}

/** Setup step 1: pick a language (before connecting a wallet). */
export function LanguageStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const { lang, t, setLang } = useLang();
  return (
    <div className={s.content}>
      <StepHead onBack={onBack} step={1} />
      <div>
        <h1 className={s.h1}>{t("lang.title")}</h1>
        <p className={s.lead}>{t("lang.subtitle")}</p>
      </div>
      <LanguageSelect label={t("lang.label")} onChange={setLang} value={lang} />
      <LanguageNote lang={lang} />
      <button
        className={s.btn}
        onClick={() => {
          setLang(lang);
          onDone();
        }}
        type="button"
      >
        {t("lang.continue")}
      </button>
    </div>
  );
}
