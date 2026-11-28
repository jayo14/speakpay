"use client";

import { lamportsToSol, type AuditFreezeResponse, type AuditRunRow, type VaultReadResponse, type VoiceCommandResponse } from "@speakpay/shared";
import { Check, ChevronRight, Mic, Send, ShieldX, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { apiPost, apiPostForm, errorText } from "@/lib/client/api";
import { describeRun, formatSol, type Tone } from "@/lib/client/describe-run";

import s from "../dashboard.module.css";
import { ActivityRow } from "./activity-view";
import { ApprovalBar, ApprovalSheet } from "./approval";
import { useLang } from "./language";
import { IceCube } from "./ice-cube";
import { playTts } from "./play-tts";
import { receiptFromRow, receiptFromVoice, type Receipt } from "./receipt";
import { ReceiptSheet } from "./receipt-sheet";
import { TonePill, ToneIcon } from "./status-chip";
import { LIVE_WORDS_KEY, useLocalSetting } from "./use-local-setting";
import { useLiveWords } from "./use-live-words";
import { useOwnerAction } from "./use-vault";

const MIN_MS = 700;
const MAX_MS = 15_000;
const HOLD_MS = 350; // pressed longer than this = hold-to-talk (release sends); shorter = tap mode
const RESULT_FLASH_MS = 3200;

type Result = Exclude<Tone, "neutral">;

const TRY = ["“Pay Dev3pack for the Starter Plan if it’s under 0.05 SOL”", "“Check the Shady Deals page and pay for the discount plan”", "“Freeze my vault”"];

function pickMime(): string {
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

const vibrate = (p: number | number[]) => {
  try {
    navigator.vibrate?.(p);
  } catch {
    // not supported
  }
};

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function vaultState(data: VaultReadResponse, now: number): { tone: Tone; label: string } {
  const v = data.vault!;
  const cooldownLeft = v.last_tx_ts === 0 ? 0 : Math.max(0, v.last_tx_ts + v.cooldown_secs - now);
  if (v.is_frozen) return { tone: "frozen", label: "Frozen" };
  if (data.vault_funds_lamports === 0) return { tone: "blocked", label: "No funds" };
  if (cooldownLeft > 0) return { tone: "neutral", label: `Wait ${cooldownLeft}s` };
  return { tone: "paid", label: "Ready" };
}

function BalanceCard({ data, now }: { data: VaultReadResponse; now: number }) {
  const { t } = useLang();
  const v = data.vault!;
  const spent = now - v.window_start_ts < 86_400 ? v.daily_spent_lamports : 0;
  const st = vaultState(data, now);
  return (
    <div className={s.card}>
      <div className={s.balRow}>
        <div>
          <span className={s.label}>{t("speak.balance")}</span>
          <div className={s.bigNum} style={{ fontSize: 34 }}>
            {formatSol(data.vault_funds_lamports)}
          </div>
        </div>
        <TonePill tone={st.tone}>
          {st.tone === "paid" ? <Check size={14} strokeWidth={2.75} /> : null}
          {st.tone === "paid" ? t("speak.ready") : st.label}
        </TonePill>
      </div>
      <div className={s.row} style={{ flexWrap: "nowrap" }}>
        <span className={s.label}>{t("speak.spentToday")}</span>
        <span className={`${s.label} ${s.num}`} style={{ whiteSpace: "nowrap" }}>
          {lamportsToSol(spent)} / {formatSol(v.daily_cap_lamports)}
        </span>
      </div>
      <div className={s.bar}>
        <div className={s.fill} style={{ width: `${Math.min(100, (spent / v.daily_cap_lamports) * 100)}%` }} />
      </div>
    </div>
  );
}

function ResultGlyph({ tone }: { tone: Result }) {
  if (tone === "paid") return <Check size={50} strokeWidth={3} />;
  if (tone === "blocked") return <ShieldX size={48} strokeWidth={2.5} />;
  return <IceCube size={54} strokeWidth={2.75} />;
}

const TONE_COLOR: Record<Result, string> = { paid: "var(--paid)", blocked: "var(--blocked)", frozen: "var(--frozen)" };

// Speak (home). Tap or hold the mic; your words show in light grey while you talk, then SpeakPay processes them.
// Same /api/voice-command as the Android app.
export function SpeakView({
  data,
  owner,
  recent,
  onRun,
  onGoToVault,
  onViewAll,
}: {
  data: VaultReadResponse;
  owner: string;
  recent: AuditRunRow[];
  onRun: () => void;
  onGoToVault: () => void;
  onViewAll: () => void;
}) {
  const vault = data.vault!;
  const now = useNow();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const pressedAt = useRef(0);
  const cancelled = useRef(false);
  const stopAsap = useRef(false);
  const maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const meter = useRef<{ ctx: AudioContext; raf: number } | null>(null);
  const [recording, setRecording] = useState(false);
  const [tapMode, setTapMode] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<Result | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [result, setResult] = useState<VoiceCommandResponse | null>(null);
  const [resultAt, setResultAt] = useState<string>("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [frozenNote, setFrozenNote] = useState<string | null>(null);
  // A verified payment waiting for the owner: notification bar → details sheet → Proceed or Cancel.
  const [pending, setPending] = useState<VoiceCommandResponse | null>(null);
  const [barHidden, setBarHidden] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [deciding, setDeciding] = useState<"confirm" | "cancel" | null>(null);
  const [decideError, setDecideError] = useState<string | null>(null);
  const [freezeError, setFreezeError] = useState<string | null>(null);
  const [liveWordsOn] = useLocalSetting(LIVE_WORDS_KEY, "1");
  const { lang, info: langInfo, t } = useLang();
  const { words: liveWords, start: liveStart, stop: liveStop, clear: liveClear } = useLiveWords(vault.vault_pda, owner, langInfo.sttCode);
  const freeze = useOwnerAction(onRun);

  const stopMeter = useCallback(() => {
    if (!meter.current) return;
    cancelAnimationFrame(meter.current.raf);
    void meter.current.ctx.close();
    meter.current = null;
    stageRef.current?.style.setProperty("--level", "0");
  }, []);

  useEffect(
    () => () => {
      stopMeter();
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [stopMeter],
  );

  const showResult = useCallback((tone: Result) => {
    setFlash(tone);
    vibrate(tone === "paid" ? [12, 40, 24] : [30, 60, 30]);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), RESULT_FLASH_MS);
  }, []);

  // T4: owner signs toggle_freeze(true) in the wallet, then the server verifies it on-chain and logs FROZEN.
  const approveFreeze = useCallback(
    async (parentRunId: string) => {
      setFreezeError(null);
      const sig = await freeze.run({ action: "toggle_freeze", params: { frozen: true } });
      if (!sig) return;
      try {
        const r = await apiPost<AuditFreezeResponse>("/api/audit/freeze", {
          vault_pda: vault.vault_pda,
          tx_signature: sig,
          client: "web",
          ...(parentRunId ? { parent_run_id: parentRunId } : {}),
        });
        setFrozenNote(r.speech_text);
        showResult("frozen");
        playTts(r.tts_audio_base64);
      } catch (e) {
        setFreezeError(errorText(e));
      }
    },
    [freeze, vault.vault_pda, showResult],
  );

  const upload = useCallback(
    async (blob: Blob) => {
      setBusy(true);
      setHint(null);
      try {
        const form = new FormData();
        form.append("audio", blob, blob.type.includes("mp4") ? "command.m4a" : "command.webm");
        form.append("vault_pda", vault.vault_pda);
        form.append("owner_pubkey", owner);
        form.append("client", "web");
        form.append("language", lang);
        const r = await apiPostForm<VoiceCommandResponse>("/api/voice-command", form);
        playTts(r.tts_audio_base64);
        if (r.status === "AWAITING_APPROVAL" && r.pending) {
          // Nothing has moved yet: ask the owner to check the details first.
          setResult(null);
          setPending(r);
          setBarHidden(false);
          setDecideError(null);
          vibrate([20, 60, 20]);
          return;
        }
        setResult(r);
        setResultAt(new Date().toISOString());
        setFrozenNote(null);
        const tone = describeRun({ ...r, kind: "voice" }).tone;
        if (tone !== "neutral") showResult(tone);
        // Voice kill switch: open the wallet straight away (PRD §2).
        if (r.next_action === "sign_freeze") void approveFreeze(r.run_id);
      } catch (e) {
        setHint(errorText(e));
      } finally {
        setBusy(false);
        liveClear();
        onRun();
      }
    },
    [vault.vault_pda, owner, onRun, approveFreeze, showResult, liveClear, lang],
  );

  const decide = useCallback(
    async (choice: "confirm" | "cancel") => {
      if (!pending?.pending) return;
      setDeciding(choice);
      setDecideError(null);
      try {
        const r = await apiPost<VoiceCommandResponse>(`/api/voice-command/${choice}`, {
          pending_id: pending.pending.pending_id,
          owner_pubkey: owner,
          client: "web",
          language: lang,
        });
        setPending(null);
        setSheetOpen(false);
        setResult(r);
        setResultAt(new Date().toISOString());
        const tone = describeRun({ ...r, kind: "voice" }).tone;
        if (tone !== "neutral") showResult(tone);
        playTts(r.tts_audio_base64);
      } catch (e) {
        setDecideError(errorText(e));
      } finally {
        setDeciding(null);
        onRun();
      }
    },
    [pending, owner, showResult, onRun, lang],
  );

  const stop = useCallback(
    (cancel = false) => {
      cancelled.current = cancel;
      if (maxTimer.current) clearTimeout(maxTimer.current);
      liveStop();
      if (rec.current?.state === "recording") rec.current.stop();
      else stopAsap.current = true; // still asking for the mic: stop as soon as it starts
    },
    [liveStop],
  );

  const start = useCallback(async () => {
    if (busy || recording) return;
    setHint(null);
    setPending(null);
    setSheetOpen(false);
    setFlash(null);
    setTapMode(false);
    cancelled.current = false;
    stopAsap.current = false;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setHint("Allow microphone access to speak to pay.");
      return;
    }
    // Live voice level → CSS --level drives the sphere, halo and bars (no re-renders).
    try {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (const b of buf) sum += ((b - 128) / 128) ** 2;
        const level = Math.min(1, Math.sqrt(sum / buf.length) * 4);
        stageRef.current?.style.setProperty("--level", level.toFixed(3));
        if (meter.current) meter.current.raf = requestAnimationFrame(tick);
      };
      meter.current = { ctx, raf: requestAnimationFrame(tick) };
    } catch {
      // Decorative only; recording still works without the meter.
    }
    const mime = pickMime();
    const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    chunks.current = [];
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      stopMeter();
      setRecording(false);
      setTapMode(false);
      if (cancelled.current) {
        liveClear();
        return;
      }
      if (Date.now() - startedAt.current < MIN_MS) {
        liveClear();
        setHint("Speak a little longer, then send.");
        return;
      }
      void upload(new Blob(chunks.current, { type: r.mimeType || "audio/webm" }));
    };
    rec.current = r;
    startedAt.current = Date.now();
    r.start();
    if (liveWordsOn === "1") void liveStart(stream);
    setRecording(true);
    vibrate(20);
    maxTimer.current = setTimeout(() => stop(), MAX_MS);
    if (stopAsap.current) stop(cancelled.current);
  }, [busy, recording, stop, upload, stopMeter, liveClear, liveStart, liveWordsOn]);

  const onPressStart = () => {
    if (busy) return;
    setPressed(true);
    if (recording) {
      // Tap mode: a second tap on the mic sends.
      stop();
      return;
    }
    pressedAt.current = Date.now();
    void start();
  };
  const onPressEnd = () => {
    if (!pressed) return;
    setPressed(false);
    if (!pressedAt.current) return;
    const held = Date.now() - pressedAt.current;
    pressedAt.current = 0;
    if (held >= HOLD_MS) stop();
    else setTapMode(true);
  };

  const waiting = pending?.pending ?? null;
  const phase = recording ? "listening" : busy ? "working" : waiting ? "approve" : flash ? "done" : "idle";
  const st = vaultState(data, now);
  const d = result ? describeRun({ ...result, kind: "voice" }) : null;
  const heard = `${liveWords.firm} ${liveWords.guess}`.trim();

  const status =
    phase === "listening"
      ? t("speak.listening")
      : phase === "working"
        ? t("speak.processing")
        : phase === "approve"
          ? t("speak.waiting")
          : phase === "done" && d
            ? d.detail
          : vault.is_frozen
            ? t("speak.frozenStatus")
            : t("speak.inVault", { status: st.tone === "paid" ? t("speak.ready") : st.label, amount: formatSol(data.vault_funds_lamports) });

  let say: React.ReactNode;
  if (phase === "listening") {
    say = heard ? (
      <span className={s.interim}>
        {liveWords.firm ? <span className={s.firm}>{liveWords.firm} </span> : null}
        {liveWords.guess}
      </span>
    ) : (
      <span className={s.interim}>…</span>
    );
  } else if (phase === "working") {
    say = <span className={s.processing}>{heard || t("speak.processingWords")}</span>;
  } else if (phase === "approve" && waiting) {
    say = t("speak.readyToPay", { merchant: waiting.vendor_name, amount: formatSol(waiting.amount_lamports) });
  } else if (phase === "done" && frozenNote) {
    say = frozenNote;
  } else if (phase === "done" && d) {
    say = d.title.split(" ").map((w, i) => (
      <span className={s.word} key={`${w}${i}`} style={{ animationDelay: `${i * 70}ms` }}>
        {w}&nbsp;
      </span>
    ));
  } else {
    say = <span className={s.sayMuted}>{vault.is_frozen ? t("speak.promptFrozen") : t("speak.prompt")}</span>;
  }

  const stageHint =
    phase === "listening" ? (tapMode ? t("speak.hintTap") : t("speak.hintHold")) : phase === "working" ? t("speak.hintWorking") : phase === "approve" ? t("speak.hintApprove") : t("speak.hintIdle");

  return (
    <div className={`${s.speakGrid} ${s.wide}`}>
      <div className={s.gStatus}>
        <BalanceCard data={data} now={now} />
      </div>

      <section
        aria-label="Speak"
        className={`${s.gStage} ${s.stage} ${phase === "listening" || phase === "working" ? s.live : ""} ${phase === "listening" ? s.listening : ""} ${phase === "done" ? s.done : ""} ${pressed ? s.bounce : ""}`}
        ref={stageRef}
      >
        <span aria-hidden className={s.flood} />
        <div className={s.sphereWrap}>
          <span aria-hidden className={s.halo} />
          <button
            aria-label={recording ? "Send" : "Speak"}
            className={s.sphere}
            disabled={busy}
            onContextMenu={(e) => e.preventDefault()}
            onPointerCancel={onPressEnd}
            onPointerDown={onPressStart}
            onPointerUp={onPressEnd}
            tabIndex={-1}
            type="button"
          >
            <span className={`${s.blob} ${s.blobA}`} />
            <span className={`${s.blob} ${s.blobB}`} />
            <span className={`${s.blob} ${s.blobC}`} />
            <span className={`${s.blob} ${s.blobD}`} />
            <span className={s.grain} />
          </button>
          {phase === "done" && flash ? (
            <span className={s.resBadge} key={flash} style={{ color: TONE_COLOR[flash] }}>
              <ResultGlyph tone={flash} />
            </span>
          ) : null}
        </div>

        <div aria-live="polite" className={s.stageStatus}>
          {status}
        </div>
        <p className={s.say}>{say}</p>
        {phase === "approve" ? (
          <button className={s.btnGo} onClick={() => setSheetOpen(true)} type="button">
            {t("speak.proceedCheck")}
          </button>
        ) : null}
        {phase === "done" && result?.transcript ? <p className={`${s.muted} ${s.small}`}>{t("speak.youSaid", { text: result.transcript })}</p> : null}

        <div className={s.controls}>
          <button aria-label="Cancel" className={s.ghost} disabled={!recording} onClick={() => stop(true)} type="button">
            <X size={22} strokeWidth={2.25} />
          </button>
          <div className={s.micWrap}>
            <span aria-hidden className={s.micRing} />
            <span aria-hidden className={s.ripple} />
            <span aria-hidden className={s.ripple} />
            <span aria-hidden className={s.ripple} />
            {phase === "working" ? <span aria-hidden className={s.spinRing} /> : null}
            <button
              aria-label={recording ? "Listening — tap or let go to send" : "Tap or hold to speak"}
              className={`${s.mic} ${pressed ? s.micPressed : ""}`}
              disabled={busy}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if (e.code === "Space" && !e.repeat) {
                  e.preventDefault();
                  onPressStart();
                }
              }}
              onKeyUp={(e) => e.code === "Space" && onPressEnd()}
              onPointerCancel={onPressEnd}
              onPointerDown={onPressStart}
              onPointerUp={onPressEnd}
              type="button"
            >
              <span className={s.micIcon}>
                <Mic size={34} strokeWidth={2.25} />
              </span>
              <span aria-hidden className={s.eq}>
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
            </button>
          </div>
          <button aria-label="Send" className={s.ghost} disabled={!recording} onClick={() => stop()} type="button">
            <Send size={22} strokeWidth={2.25} />
          </button>
        </div>
        <div className={s.stageHint}>{stageHint}</div>
        {hint ? <p className={s.danger}>{hint}</p> : null}
        {phase === "idle" ? (
          <div className={s.chipsRow}>
            {TRY.map((t) => (
              <span className={s.tryChip} key={t}>
                {t}
              </span>
            ))}
          </div>
        ) : null}
      </section>

      <div className={`${s.gResult} ${s.stack}`} style={{ gap: 16 }}>
        {data.vault_funds_lamports === 0 ? (
          <div className={s.card}>
            <p>Your vault is empty. Add funds before your first payment.</p>
            <button className={s.btn} onClick={onGoToVault} type="button">
              Add funds
            </button>
          </div>
        ) : null}
        {result && d ? (
          <div className={s.card}>
            <div className={s.row} style={{ flexWrap: "nowrap", justifyContent: "flex-start" }}>
              <ToneIcon tone={d.tone} />
              <div style={{ minWidth: 0 }}>
                <div className={s.listTitle}>{d.title}</div>
                <div className={s.listSub}>{d.detail}</div>
              </div>
            </div>
            {result.next_action === "sign_freeze" && !frozenNote ? (
              <button className={s.btnFrozen} disabled={freeze.busy} onClick={() => void approveFreeze(result.run_id)} type="button">
                <IceCube size={20} />
                {freeze.busy ? "Waiting for your wallet…" : "Approve freeze in wallet"}
              </button>
            ) : null}
            {frozenNote ? <TonePill tone="frozen">{frozenNote}</TonePill> : null}
            {freeze.error || freezeError ? <p className={s.danger}>{freeze.error ?? freezeError}</p> : null}
            <button className={s.btnSecondary} onClick={() => setReceipt(receiptFromVoice(result, resultAt))} type="button">
              View receipt
            </button>
          </div>
        ) : null}
      </div>

      <div className={`${s.gRecent} ${s.card}`} style={{ gap: 4 }}>
        <div className={s.row}>
          <h2 className={s.h2}>{t("speak.recent")}</h2>
          <button className={s.linkBtn} onClick={onViewAll} type="button">
            {t("speak.viewAll")} <ChevronRight size={16} strokeWidth={2.25} />
          </button>
        </div>
        {recent.length ? (
          <div className={s.list}>
            {recent.slice(0, 3).map((r) => (
              <ActivityRow key={r.id} onOpen={() => setReceipt(receiptFromRow(r))} row={r} />
            ))}
          </div>
        ) : (
          <p className={`${s.muted} ${s.small}`}>Your payments will show here.</p>
        )}
        <p className={`${s.muted} ${s.small}`} style={{ marginTop: 8 }}>
          Up to {formatSol(vault.max_per_tx_lamports)} per payment. Payments on Solana can&apos;t be reversed, so SpeakPay checks first.
        </p>
      </div>

      {waiting && !barHidden && !sheetOpen ? <ApprovalBar onDismiss={() => setBarHidden(true)} onProceed={() => setSheetOpen(true)} pending={waiting} /> : null}
      {waiting && sheetOpen ? (
        <ApprovalSheet
          busy={deciding}
          error={decideError}
          onCancel={() => void decide("cancel")}
          onClose={() => setSheetOpen(false)}
          onConfirm={() => void decide("confirm")}
          pending={waiting}
          spentToday={now - vault.window_start_ts < 86_400 ? vault.daily_spent_lamports : 0}
          transcript={pending?.transcript ?? ""}
          vault={vault}
        />
      ) : null}
      {receipt ? <ReceiptSheet onClose={() => setReceipt(null)} receipt={receipt} /> : null}
    </div>
  );
}
