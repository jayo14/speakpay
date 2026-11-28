"use client";

import { DEMO_POLICY } from "@speakpay/shared";

import { formatSol } from "@/lib/client/describe-run";

import s from "../dashboard.module.css";
import { useLang } from "./language";
import { LogoMark } from "./logo";

/** Logo on a plum tile (same as the app icon). */
export function LogoTile({ size = 40 }: { size?: number }) {
  return (
    <span style={{ alignItems: "center", background: "#3D1766", borderRadius: size * 0.28, color: "#C9B6F2", display: "inline-grid", flex: "none", height: size, justifyItems: "center", width: size }}>
      <LogoMark size={size * 0.7} />
    </span>
  );
}

// First screen: two floating cards showing the default spending limits, and coins, one clear action. No sign-up — the wallet is the account.
export function Welcome({ onStart }: { onStart: () => void }) {
  const { t } = useLang();
  return (
    <div className={s.welcome}>
      <div className={s.wTop}>
        <span className={s.brand}>
          <LogoTile size={36} />
          SpeakPay
        </span>
        <span className={s.devnet}>Devnet</span>
      </div>
      <div className={s.wBody}>
        <div aria-hidden className={s.art}>
          <div className={`${s.card3} ${s.cBack}`}>
            <LogoMark size={28} />
            <div>
              <small>Per day</small>
              <b>{formatSol(DEMO_POLICY.dailyCapLamports)}</b>
            </div>
          </div>
          <div className={`${s.card3} ${s.cFront}`}>
            <LogoMark size={28} />
            <div>
              <small>Per payment</small>
              <b>{formatSol(DEMO_POLICY.maxPerTxLamports)}</b>
            </div>
          </div>
          <div className={`${s.coin} ${s.coin1}`}>
            <LogoMark size={46} />
          </div>
          <div className={`${s.coin} ${s.coin2}`}>SOL</div>
        </div>
        <div className={s.wRight}>
          <div className={s.wText}>
            <h1>{t("welcome.title")}</h1>
            <p>{t("welcome.subtitle")}</p>
          </div>
          <div className={s.wBtns}>
            <button className={s.btnInk} onClick={onStart} type="button">
              {t("welcome.start")}
            </button>
            <span className={s.fine}>{t("welcome.noSignup")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
