"use client";

import { getStrings, type AuditRunRow } from "@speakpay/shared";
import { useState } from "react";

import { describeRun, formatSol, type Tone } from "@/lib/client/describe-run";

import s from "../dashboard.module.css";
import { receiptFromRow, type Receipt } from "./receipt";
import { ReceiptBody, ReceiptSheet } from "./receipt-sheet";
import { ToneIcon } from "./status-chip";
import { LANGUAGE_KEY, useLocalSetting } from "./use-local-setting";
import { LogoTile } from "./welcome";

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  const days = (today.getTime() - d.getTime()) / 86_400_000;
  return days < 7 ? d.toLocaleDateString([], { weekday: "long" }) : d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

/** One plain-language row; shared by Activity, Recent and the bell. */
export function ActivityRow({ row, onOpen, selected }: { row: AuditRunRow; onOpen: () => void; selected?: boolean }) {
  const d = describeRun(row);
  return (
    <button className={`${s.listItem} ${selected ? s.listItemSel : ""}`} onClick={onOpen} type="button">
      <ToneIcon tone={d.tone} />
      <span style={{ minWidth: 0 }}>
        <span className={s.listTitle} style={{ display: "block" }}>
          {d.title}
        </span>
        <span className={s.listSub}>
          {d.detail} · {timeLabel(row.created_at)}
        </span>
      </span>
      <span className={s.listAmount} style={{ color: d.tone === "paid" ? "var(--text)" : "var(--text-muted)" }}>
        {row.amount_lamports !== null ? (d.tone === "paid" ? `−${formatSol(row.amount_lamports)}` : formatSol(row.amount_lamports)) : ""}
      </span>
    </button>
  );
}

type Filter = "all" | Exclude<Tone, "neutral">;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "paid", label: "Paid" },
  { id: "blocked", label: "Stopped" },
  { id: "frozen", label: "Frozen" },
];

function matches(row: AuditRunRow, filter: Filter, query: string) {
  const d = describeRun(row);
  if (filter !== "all" && d.tone !== filter) return false;
  if (!query) return true;
  const q = query.toLowerCase();
  return [d.title, d.detail, row.transcript ?? ""].some((t) => t.toLowerCase().includes(q));
}

// Activity (history): every payment, block and freeze in plain language. On a computer the receipt
// stays beside the list; on a phone it opens as a sheet.
export function ActivityView({
  rows,
  error,
  live,
  query = "",
  readOnly = false,
}: {
  rows: AuditRunRow[];
  error: string | null;
  live: boolean;
  query?: string;
  readOnly?: boolean;
}) {
  const [language] = useLocalSetting(LANGUAGE_KEY, "en");
  const t = getStrings(language).activity;
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Receipt | null>(null);

  const shown = rows.filter((r) => matches(r, filter, query));
  const selected = shown.find((r) => r.id === selectedId) ?? shown[0] ?? null;
  const groups: { day: string; rows: AuditRunRow[] }[] = [];
  for (const r of shown) {
    const day = dayLabel(r.created_at);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.rows.push(r);
    else groups.push({ day, rows: [r] });
  }

  const open = (r: AuditRunRow) => {
    setSelectedId(r.id);
    if (!window.matchMedia("(min-width: 1024px)").matches) setSheet(receiptFromRow(r));
  };

  return (
    <div className={`${s.actGrid} ${s.wide}`}>
      <div className={s.stack} style={{ gap: 14, minWidth: 0 }}>
        <div className={s.row}>
          <div className={s.filters} role="group" aria-label="Show">
            {FILTERS.map((f) => {
              const label = f.id === "all" ? t.all : f.id === "paid" ? t.paid : f.id === "blocked" ? t.stopped : t.frozen;
              return (
                <button aria-pressed={filter === f.id} className={`${s.filter} ${filter === f.id ? s.filterOn : ""}`} key={f.id} onClick={() => setFilter(f.id)} type="button">
                  {label}
                </button>
              );
            })}
          </div>
          <span className={s.liveDot} style={{ color: live ? "var(--paid)" : "var(--text-muted)" }}>
            {live ? t.live : "Connecting…"}
          </span>
        </div>
        {query ? <p className={`${s.muted} ${s.small}`}>Results for “{query}”</p> : null}
        {error ? <p className={s.danger}>{error}</p> : null}
        {error && !shown.length ? null : (
        <div className={s.card} style={{ gap: 0, padding: "4px 10px 10px" }}>
          {shown.length === 0 && !error ? (
            <div className={s.empty}>
              <LogoTile size={64} />
              <strong>{rows.length ? "Nothing matches" : "No activity yet"}</strong>
              <span className={`${s.muted} ${s.small}`}>{rows.length ? "Try another filter or search." : "Tap or hold the mic on Speak and say what to pay for."}</span>
            </div>
          ) : null}
          {groups.map((g) => (
            <div className={s.list} key={g.day}>
              <div className={s.dayLabel}>{g.day}</div>
              {g.rows.map((r) => (
                <ActivityRow key={r.id} onOpen={() => open(r)} row={r} selected={selected?.id === r.id} />
              ))}
            </div>
          ))}
        </div>
        )}
        {readOnly ? null : <p className={`${s.muted} ${s.small}`}>Voice transcripts are stored publicly for this Devnet demo.</p>}
      </div>
      <aside aria-label="Receipt" className={`${s.card} ${s.receiptPanel}`}>
        {selected ? <ReceiptBody key={selected.id} receipt={receiptFromRow(selected)} /> : <p className={s.muted}>Pick a payment to see its receipt.</p>}
      </aside>
      {sheet ? <ReceiptSheet onClose={() => setSheet(null)} receipt={sheet} /> : null}
    </div>
  );
}
