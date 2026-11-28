"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { getStrings, type AuditRunRow } from "@speakpay/shared";
import { Bell, ChevronDown, CircleHelp, Mic, Moon, ReceiptText, Search, Settings, Shield, Sun } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import s from "../dashboard.module.css";
import { ActivityRow, ActivityView } from "./activity-view";
import { Avatar } from "./avatar";
import { ConnectCard } from "./connect-card";
import { LanguageStep } from "./language";
import { Logo } from "./logo";
import { ProfileStep } from "./profile-step";
import { receiptFromRow, type Receipt } from "./receipt";
import { ReceiptSheet } from "./receipt-sheet";
import { SettingsDrawer } from "./settings-drawer";
import { SpeakView } from "./speak-view";
import { short } from "./status-chip";
import { useAuditFeed } from "./use-audit-feed";
import { AVATAR_KEY, LANGUAGE_KEY, LAST_SEEN_KEY, PROFILE_DONE_KEY, USERNAME_KEY, useLocalSetting } from "./use-local-setting";
import { useTheme } from "./use-theme";
import { useVault } from "./use-vault";
import { VaultView } from "./vault-view";
import { LogoTile, Welcome } from "./welcome";

export type Tab = "speak" | "activity" | "vault";

// Same three sections, names and order on web and the Android app.
const TABS: { id: Tab; label: string; Icon: typeof Mic }[] = [
  { id: "speak", label: "Speak", Icon: Mic },
  { id: "activity", label: "Activity", Icon: ReceiptText },
  { id: "vault", label: "Vault", Icon: Shield },
];

const vibrate = (ms: number) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // not supported
  }
};

function ThemeSeg() {
  const theme = useTheme();
  return (
    <div aria-label="Theme" className={s.seg} role="group">
      <button aria-label="Light" aria-pressed={!theme.dark} className={`${s.segBtn} ${!theme.dark ? s.segOn : ""}`} onClick={() => theme.setPref("light")} type="button">
        <Sun size={18} strokeWidth={2.25} />
      </button>
      <button aria-label="Dark" aria-pressed={theme.dark} className={`${s.segBtn} ${theme.dark ? s.segOn : ""}`} onClick={() => theme.setPref("dark")} type="button">
        <Moon size={18} strokeWidth={2.25} />
      </button>
    </div>
  );
}

function ThemeToggle() {
  const theme = useTheme();
  return (
    <button aria-label={theme.dark ? "Switch to light mode" : "Switch to dark mode"} className={s.roundBtn} onClick={() => theme.setPref(theme.dark ? "light" : "dark")} type="button">
      {theme.dark ? <Sun size={20} strokeWidth={2.25} /> : <Moon size={20} strokeWidth={2.25} />}
    </button>
  );
}

/** Bell: the latest activity, with a dot when something new happened since you last looked. */
function BellMenu({ rows, onOpen }: { rows: AuditRunRow[]; onOpen: (r: AuditRunRow) => void }) {
  const [open, setOpen] = useState(false);
  const [lastSeen, setLastSeen] = useLocalSetting(LAST_SEEN_KEY, "");
  const newest = rows[0]?.created_at ?? "";
  const unread = !!newest && newest > lastSeen;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={s.popWrap}>
      <button
        aria-expanded={open}
        aria-label={unread ? "Notifications (new)" : "Notifications"}
        className={s.roundBtn}
        onClick={() => {
          setOpen((o) => !o);
          if (newest) setLastSeen(newest);
        }}
        type="button"
      >
        <Bell size={20} strokeWidth={2.25} />
        {unread ? <span className={s.badge} /> : null}
      </button>
      {open ? (
        <>
          <div aria-hidden className={s.railScrim} onClick={() => setOpen(false)} />
          <div className={s.pop} role="dialog" aria-label="Latest activity">
            <div className={s.label} style={{ padding: "6px 8px" }}>
              Latest activity
            </div>
            {rows.length ? (
              rows.slice(0, 5).map((r) => (
                <ActivityRow
                  key={r.id}
                  onOpen={() => {
                    setOpen(false);
                    onOpen(r);
                  }}
                  row={r}
                />
              ))
            ) : (
              <p className={`${s.muted} ${s.small}`} style={{ padding: 8 }}>
                Nothing yet. Payments, stops and freezes show up here.
              </p>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function Dashboard({
  readOnlyVault,
  initialTab,
}: {
  readOnlyVault: string | null;
  initialTab: Tab;
}) {
  const { publicKey, disconnect } = useWallet();
  const owner = readOnlyVault ? null : (publicKey?.toBase58() ?? null);
  const vault = useVault(owner);
  const [tab, setTabState] = useState<Tab>(initialTab);
  const [dir, setDir] = useState(1);
  const [drawer, setDrawer] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [language] = useLocalSetting(LANGUAGE_KEY, "en");
  const str = getStrings(language);
  const [entry, setEntry] = useState<"welcome" | "language" | "connect">("welcome");
  const [query, setQuery] = useState("");
  const [bellReceipt, setBellReceipt] = useState<Receipt | null>(null);
  const [username] = useLocalSetting(USERNAME_KEY, "");
  const [avatar] = useLocalSetting(AVATAR_KEY, "lavender");
  const [profileDone, setProfileDone] = useLocalSetting(PROFILE_DONE_KEY, "");
  const data = vault.data;
  const feed = useAuditFeed(readOnlyVault ?? data?.vault?.vault_pda ?? null);
  const [, setLastSeen] = useLocalSetting(LAST_SEEN_KEY, "");
  const newestRun = feed.rows[0]?.created_at ?? "";
  // Looking at Activity counts as seeing everything in it.
  useEffect(() => {
    if (tab === "activity" && newestRun) setLastSeen(newestRun);
  }, [tab, newestRun, setLastSeen]);

  const setTab = useCallback(
    (t: Tab) => {
      setDir(TABS.findIndex((x) => x.id === t) >= TABS.findIndex((x) => x.id === tab) ? 1 : -1);
      setTabState(t);
      setRailOpen(false);
      if (t !== tab) vibrate(10);
      const url = new URL(window.location.href);
      url.searchParams.set("tab", t);
      window.history.replaceState(null, "", url);
    },
    [tab],
  );

  useEffect(() => {
    if (!railOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setRailOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [railOpen]);

  // Read-only second screen for the demo: /dashboard?vault=<pda>
  if (readOnlyVault) {
    return (
      <div className={s.main} style={{ marginLeft: 0 }}>
        <div className={s.wide} style={{ display: "flex", flexDirection: "column", gap: 16, paddingTop: 28 }}>
          <div className={s.row}>
            <Logo size={30} />
            <span className={`${s.muted} ${s.small}`}>Live activity · read only · Devnet</span>
          </div>
          <ActivityView error={feed.error} live={feed.live} readOnly rows={feed.rows} />
        </div>
      </div>
    );
  }

  // First screen for anyone not connected yet.
  if (!owner && entry === "welcome") return <Welcome onStart={() => setEntry("language")} />;

  const setupDone = !!data?.vault && (data.vault_funds_lamports > 0 || data.vault.tx_count > 0);
  const inSetup = !owner || profileDone !== "1" || (!!data && !setupDone);

  // First-run flow: Welcome → Language → Connect → Profile → Rules → Funds, each with a back button.
  let body: React.ReactNode;
  if (!owner && entry === "language") body = <LanguageStep onBack={() => setEntry("welcome")} onDone={() => setEntry("connect")} />;
  else if (!owner) body = <ConnectCard onBack={() => setEntry("language")} />;
  else if (profileDone !== "1") body = <ProfileStep onBack={() => void disconnect()} />;
  else if (!data) body = <p className={s.muted}>{vault.error ?? "Reading your vault from Solana…"}</p>;
  else if (tab === "vault" || !setupDone)
    body = <VaultView data={data} onBackToProfile={() => setProfileDone("")} onChanged={vault.refresh} username={username} />;
  else if (tab === "activity") body = <ActivityView error={feed.error} live={feed.live} query={query} rows={feed.rows} />;
  else
    body = (
      <SpeakView
        data={data}
        onGoToVault={() => setTab("vault")}
        onRun={vault.refresh}
        onViewAll={() => setTab("activity")}
        owner={owner}
        recent={feed.rows}
      />
    );

  const activeTab: Tab = inSetup ? "vault" : tab;
  const activeIndex = TABS.findIndex((t) => t.id === activeTab);
  const showNav = !inSetup;
  const title = inSetup ? "" : (TABS[activeIndex]?.label ?? "");
  const newest = newestRun;

  return (
    <div className={s.app}>
      {/* Desktop icon rail: click the rail (or the logo) to show labels; click outside or press Esc to close. */}
      {railOpen ? <div aria-hidden className={s.railScrim} onClick={() => setRailOpen(false)} /> : null}
      <aside
        aria-label="Main menu"
        className={`${s.rail} ${railOpen ? s.railOpen : ""}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) setRailOpen((o) => !o);
        }}
      >
        <button aria-expanded={railOpen} aria-label={railOpen ? "Collapse menu" : "Expand menu"} className={s.railBrand} onClick={() => setRailOpen((o) => !o)} type="button">
          <span className={s.railIcon}>
            <LogoTile size={46} />
          </span>
          <span className={s.railLabel} style={{ fontSize: 19, fontWeight: 800, color: "var(--text)" }}>
            SpeakPay
          </span>
        </button>
        {showNav ? (
          <nav aria-label="Sections" className={s.railNav}>
            <span aria-hidden className={s.railInd} style={{ transform: `translateY(${activeIndex * 62}px)` }} />
            {TABS.map(({ id, label, Icon }) => (
              <button
                aria-current={activeTab === id ? "page" : undefined}
                className={`${s.navItem} ${s.filled} ${activeTab === id ? s.navItemActive : ""}`}
                key={id}
                onClick={() => setTab(id)}
                title={railOpen ? undefined : label}
                type="button"
              >
                <span className={s.railIcon}>
                  <Icon size={26} strokeWidth={2.4} />
                </span>
                {id === "activity" && activeTab !== "activity" && newest && feed.rows.length ? <NewDot newest={newest} /> : null}
                <span className={s.railLabel}>{id === "speak" ? str.tabs.speak : id === "activity" ? str.tabs.activity : str.tabs.vault}</span>
              </button>
            ))}
          </nav>
        ) : null}
        {/* No profile or settings until setup is finished: there's no profile yet. */}
        {showNav ? (
          <>
          <span className={s.railSep} />
          <button
            className={`${s.navItem} ${s.filled}`}
            onClick={() => {
              setRailOpen(false);
              setDrawer(true);
            }}
            title={railOpen ? undefined : "Profile & settings"}
            type="button"
          >
            <span className={s.railIcon}>
              <Settings size={26} strokeWidth={2.4} />
            </span>
            <span className={s.railLabel}>Profile &amp; settings</span>
          </button>
          </>
        ) : null}
        <div className={s.sidebarSpacer} onClick={() => setRailOpen((o) => !o)} />
        <a
          className={`${s.navItem} ${s.filled}`}
          href="https://github.com/jayo14/speakpay#readme"
          rel="noreferrer"
          target="_blank"
          title={railOpen ? undefined : "Help & support"}
        >
          <span className={s.railIcon}>
            <CircleHelp size={26} strokeWidth={2.4} />
          </span>
          <span className={s.railLabel}>Help &amp; support</span>
        </a>
      </aside>

      <main className={s.main}>
        {/* Desktop header */}
        <header className={s.header}>
          <h1 className={s.pageTitle}>{title}</h1>
          {showNav ? (
            <label className={s.search}>
              <Search size={18} strokeWidth={2.25} />
              <input
                aria-label="Search activity"
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (e.target.value && tab !== "activity") setTab("activity");
                }}
                placeholder="Search activity…"
                type="search"
                value={query}
              />
            </label>
          ) : null}
          <ThemeSeg />
          {showNav ? <BellMenu onOpen={(r) => setBellReceipt(receiptFromRow(r))} rows={feed.rows} /> : null}
          {showNav ? (
            <button aria-label="Profile and settings" className={s.who} onClick={() => setDrawer(true)} type="button">
              <Avatar color={avatar} size={44} username={username} />
              <span>
                <b>{username ? `@${username}` : "Your profile"}</b>
                {owner ? <small>{short(owner, 4)}</small> : null}
              </span>
              <ChevronDown size={16} strokeWidth={2.25} />
            </button>
          ) : null}
        </header>

        {/* Phone + tablet header */}
        <header className={s.topbar}>
          {showNav ? (
            <button aria-label="Profile and settings" className={s.avatarBtn} onClick={() => setDrawer(true)} type="button">
              <Avatar color={avatar} size={40} username={username} />
            </button>
          ) : null}
          {title ? <h1 className={s.pageTitle}>{title}</h1> : <span style={{ flex: 1 }}><Logo size={26} /></span>}
          <ThemeToggle />
          {showNav ? <BellMenu onOpen={(r) => setBellReceipt(receiptFromRow(r))} rows={feed.rows} /> : null}
        </header>

        <div className={s.view} key={inSetup ? `setup:${!owner}:${entry}:${profileDone}:${!!data?.vault}` : activeTab} style={{ ["--dir" as string]: dir }}>
          {body}
        </div>
      </main>

      {/* Phone + tablet bottom dock */}
      {showNav ? (
        <nav aria-label="Sections" className={s.dock}>
          <div className={s.dockIn}>
            <span aria-hidden className={s.dockInd} style={{ left: `calc(${activeIndex} * 33.333% + (33.333% - 64px) / 2)`, transition: "left 420ms var(--spring)" }} />
            {TABS.map(({ id, label, Icon }) => (
              <button
                aria-current={activeTab === id ? "page" : undefined}
                className={`${s.dockBtn} ${s.filled} ${activeTab === id ? s.dockActive : ""}`}
                key={id}
                onClick={() => setTab(id)}
                type="button"
              >
                <Icon size={24} strokeWidth={activeTab === id ? 2.4 : 2} />
                {id === "activity" && activeTab !== "activity" && newest ? <NewDot dock newest={newest} /> : null}
                {label}
              </button>
            ))}
          </div>
        </nav>
      ) : null}

      {bellReceipt ? <ReceiptSheet onClose={() => setBellReceipt(null)} receipt={bellReceipt} /> : null}
      {drawer ? <SettingsDrawer onClose={() => setDrawer(false)} /> : null}
    </div>
  );
}

/** Green dot on Activity when there's a run newer than the last one you looked at. */
function NewDot({ newest, dock }: { newest: string; dock?: boolean }) {
  const [lastSeen] = useLocalSetting(LAST_SEEN_KEY, "");
  if (!(newest > lastSeen)) return null;
  return <span aria-hidden className={dock ? s.dockDot : s.navDot} />;
}
