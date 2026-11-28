"use client";

import { explorerAddressUrl, type PendingPayment, type VaultState } from "@speakpay/shared";
import { BellRing, Check, Copy, ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";

import { formatSol } from "@/lib/client/describe-run";

import s from "../dashboard.module.css";
import { useLang } from "./language";

function useSecondsLeft(expiresAt: string) {
  const [left, setLeft] = useState(() => Math.max(0, Math.round((Date.parse(expiresAt) - Date.now()) / 1000)));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, Math.round((Date.parse(expiresAt) - Date.now()) / 1000))), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  return left;
}

const mmss = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;

/** Notification bar: a verified payment is waiting. Green Proceed opens the details to cross-check. */
export function ApprovalBar({ pending, onProceed, onDismiss }: { pending: PendingPayment; onProceed: () => void; onDismiss: () => void }) {
  const { t } = useLang();
  const left = useSecondsLeft(pending.expires_at);
  return (
    <div aria-live="assertive" className={s.notice} role="alert">
      <span className={s.noticeIcon}>
        <BellRing size={20} strokeWidth={2.25} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block" }}>
          {t("speak.readyToPay", { merchant: pending.vendor_name, amount: formatSol(pending.amount_lamports) })}
        </strong>
        <span className={`${s.muted} ${s.small}`}>{left > 0 ? t("approve.barSub", { time: mmss(left) }) : t("approve.expiredShort")}</span>
      </div>
      <button className={s.btnGo} disabled={left === 0} onClick={onProceed} type="button">
        {t("approve.proceed")}
      </button>
      <button aria-label="Hide" className={s.iconBtn} onClick={onDismiss} type="button">
        <X size={18} strokeWidth={2} />
      </button>
    </div>
  );
}

/** Details sheet: where the money goes and why, then Proceed (pays) or Cancel. */
export function ApprovalSheet({
  pending,
  transcript,
  vault,
  spentToday,
  busy,
  error,
  onConfirm,
  onCancel,
  onClose,
}: {
  pending: PendingPayment;
  transcript: string;
  vault: VaultState;
  spentToday: number;
  busy: "confirm" | "cancel" | null;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  onClose: () => void;
}) {
  const { t } = useLang();
  const left = useSecondsLeft(pending.expires_at);
  const [copied, setCopied] = useState(false);
  const leftToday = Math.max(0, vault.daily_cap_lamports - spentToday);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  return (
    <>
      <div aria-hidden className={s.overlay} onClick={() => !busy && onClose()} />
      <section aria-label={t("approve.title")} aria-modal="true" className={s.sheet} role="dialog">
        <div className={s.grabber} />
        <div className={s.row}>
          <span className={s.label}>{t("approve.title")}</span>
          <button aria-label="Close" className={s.iconBtn} disabled={!!busy} onClick={onClose} type="button">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className={s.stack} style={{ alignItems: "center", gap: 4, padding: "14px 0 18px", textAlign: "center" }}>
          <span className={s.label}>{t("approve.youPay")}</span>
          <span className={s.bigNum}>{formatSol(pending.amount_lamports)}</span>
          <span style={{ fontWeight: 700, fontSize: 18 }}>
            {pending.vendor_name}
            {pending.plan_name ? ` · ${pending.plan_name}` : ""}
          </span>
        </div>

        <dl className={s.kv}>
          <dt>{t("approve.toWallet")}</dt>
          <dd>
            <span className={s.mono} style={{ display: "block" }}>
              {pending.recipient_pubkey}
            </span>
            <span style={{ display: "inline-flex", gap: 14, marginTop: 6 }}>
              <button
                className={s.linkBtn}
                onClick={() => {
                  void navigator.clipboard?.writeText(pending.recipient_pubkey).then(() => setCopied(true));
                }}
                type="button"
              >
                {copied ? <Check size={14} strokeWidth={2.25} /> : <Copy size={14} strokeWidth={2} />} {copied ? t("approve.copied") : t("approve.copy")}
              </button>
              <a className={s.linkBtn} href={explorerAddressUrl(pending.recipient_pubkey)} rel="noreferrer" target="_blank">
                Explorer <ExternalLink size={14} strokeWidth={2} />
              </a>
            </span>
          </dd>
          <dt>{t("approve.page")}</dt>
          <dd>
            <a href={pending.target_url} rel="noreferrer" target="_blank">
              {pending.target_url.replace(/^https?:\/\//, "")}
            </a>
            <span className={`${s.muted} ${s.small}`} style={{ display: "block" }}>
              {t("approve.noHidden")}
            </span>
          </dd>
          {pending.terms_summary ? (
            <>
              <dt>{t("approve.terms")}</dt>
              <dd>{pending.terms_summary}</dd>
            </>
          ) : null}
          {transcript ? (
            <>
              <dt>{t("approve.youSaidLabel")}</dt>
              <dd>“{transcript}”</dd>
            </>
          ) : null}
          <dt>{t("approve.limits")}</dt>
          <dd>
            {t("approve.limitsValue", { max: formatSol(vault.max_per_tx_lamports), left: formatSol(leftToday) })}
          </dd>
          <dt>{t("approve.network")}</dt>
          <dd>Solana Devnet</dd>
        </dl>

        {error ? (
          <p className={s.danger} style={{ marginTop: 14 }}>
            {error}
          </p>
        ) : null}
        <div className={s.stack} style={{ gap: 10, marginTop: 20 }}>
          <button className={`${s.btnGo} ${s.btnGoBig}`} disabled={!!busy || left === 0} onClick={onConfirm} type="button">
            {busy === "confirm" ? t("approve.paying") : left === 0 ? t("approve.expired") : t("approve.proceedPay", { amount: formatSol(pending.amount_lamports) })}
          </button>
          <button className={s.btnSecondary} disabled={!!busy} onClick={onCancel} type="button">
            {busy === "cancel" ? t("approve.cancelling") : t("approve.cancel")}
          </button>
          <span className={`${s.muted} ${s.small}`} style={{ textAlign: "center" }}>
            {left > 0 ? t("approve.nothingSent", { time: mmss(left) }) : t("approve.expiredLong")}
          </span>
        </div>
      </section>
    </>
  );
}
