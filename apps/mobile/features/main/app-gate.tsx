import { getStrings } from '@speakpay/shared'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import * as Haptics from 'expo-haptics'
import { Mic, Moon, ReceiptText, Shield, Sun } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, AppState, Pressable, View } from 'react-native'
import Animated, { FadeInLeft, FadeInRight, useAnimatedStyle, withSpring } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Avatar } from '@/components/brand'
import { Button, Screen, Txt } from '@/components/ui'
import { fonts, palettes } from '@/constants/theme'
import { ActivityScreen } from '@/features/activity/activity-screen'
import { useAuditFeed } from '@/features/activity/use-audit-feed'
import { hasPin } from '@/features/lock/pin'
import { LockScreen } from '@/features/lock/lock-screen'
import { SettingsDrawer } from '@/features/main/settings-drawer'
import { BiometricStep, ConnectStep, CreatePinStep, LanguageStep, ProfileStep, WelcomeStep } from '@/features/onboarding/onboarding-steps'
import { usePalette, usePrefs } from '@/features/prefs/prefs-provider'
import { SpeakScreen } from '@/features/speak/speak-screen'
import { useVault } from '@/features/vault/use-vault'
import { FundsStep, RulesStep, VaultScreen } from '@/features/vault/vault-screen'
import { formatError } from '@/utils/format-error'

type Tab = 'speak' | 'activity' | 'vault'
const TABS: { id: Tab; label: string; Icon: typeof Mic }[] = [
  { id: 'speak', label: 'Speak', Icon: Mic },
  { id: 'activity', label: 'Activity', Icon: ReceiptText },
  { id: 'vault', label: 'Vault', Icon: Shield },
]
const RELOCK_AFTER_MS = 60_000
const spring = { damping: 16, stiffness: 180, mass: 0.7 }

/** Avatar (opens profile & settings) · page title · light/dark switch. */
function Header({ title, onProfile }: { title: string; onProfile: () => void }) {
  const p = usePalette()
  const { prefs, set } = usePrefs()
  const dark = p.bg === palettes.dark.bg
  return (
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12, paddingBottom: 6, paddingHorizontal: 20, paddingTop: 8 }}>
      <Pressable accessibilityLabel="Profile and settings" accessibilityRole="button" onPress={onProfile}>
        <Avatar color={prefs.avatar} size={40} username={prefs.username} />
      </Pressable>
      <Txt style={{ flex: 1, fontSize: 28, letterSpacing: -0.6 }} variant="h1">
        {title}
      </Txt>
      <Pressable
        accessibilityLabel={dark ? 'Switch to light mode' : 'Switch to dark mode'}
        accessibilityRole="button"
        onPress={() => {
          void Haptics.selectionAsync().catch(() => undefined)
          set({ theme: dark ? 'light' : 'dark' })
        }}
        style={({ pressed }) => ({ alignItems: 'center', backgroundColor: p.surface, borderRadius: 22, height: 44, justifyContent: 'center', transform: [{ scale: pressed ? 0.9 : 1 }], width: 44 })}
      >
        {dark ? <Sun color={p.text} size={20} strokeWidth={2.25} /> : <Moon color={p.text} size={20} strokeWidth={2.25} />}
      </Pressable>
    </View>
  )
}

/** Bottom dock: three tabs, a pill that springs to the active one, filled icon + bold label when active. */
function Dock({ tab, onTab, newActivity }: { tab: Tab; onTab: (t: Tab) => void; newActivity: boolean }) {
  const p = usePalette()
  const insets = useSafeAreaInsets()
  const [w, setW] = useState(0)
  const i = TABS.findIndex((x) => x.id === tab)
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: withSpring((w / 3) * i + (w / 3 - 64) / 2, spring) }] }))
  return (
    <View
      style={{
        backgroundColor: p.surface,
        borderTopColor: p.line,
        borderTopWidth: 1,
        bottom: 0,
        left: 0,
        paddingBottom: Math.max(insets.bottom, 10),
        paddingHorizontal: 12,
        paddingTop: 6,
        position: 'absolute',
        right: 0,
      }}
    >
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row' }}>
        {w ? <Animated.View style={[{ backgroundColor: p.primarySoft, borderRadius: 16, height: 32, left: 0, position: 'absolute', top: 6, width: 64 }, pill]} /> : null}
        {TABS.map(({ id, label, Icon }) => {
          const on = id === tab
          const c = on ? p.primary : p.textMuted
          return (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              key={id}
              onPress={() => onTab(id)}
              style={({ pressed }) => ({ alignItems: 'center', flex: 1, gap: 6, minHeight: 60, paddingTop: 10, transform: [{ scale: pressed ? 0.9 : 1 }] })}
            >
              <Icon color={c} fill={c} fillOpacity={on ? 0.3 : 0.15} size={24} strokeWidth={on ? 2.4 : 2} />
              {id === 'activity' && newActivity && !on ? (
                <View style={{ backgroundColor: p.paid, borderColor: p.surface, borderRadius: 6, borderWidth: 2, height: 11, left: '50%', marginLeft: 6, position: 'absolute', top: 7, width: 11 }} />
              ) : null}
              <Txt style={{ color: c, fontFamily: on ? fonts.bold : fonts.semibold, fontSize: 11 }}>{label}</Txt>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

/** Decides what to show: onboarding → lock → setup → the three sections. */
export function AppGate() {
  const p = usePalette()
  const { prefs, ready, set } = usePrefs()
  const { account } = useMobileWallet()
  const owner = account?.address.toBase58()
  const vault = useVault(owner)
  const [unlocked, setUnlocked] = useState(false)
  const [tab, setTabState] = useState<Tab>('speak')
  const [dir, setDir] = useState(1)
  const [seen, setSeen] = useState('')
  const [drawer, setDrawer] = useState(false)
  const feed = useAuditFeed(vault.data?.vault?.vault_pda ?? null)
  const newest = feed.rows[0]?.created_at ?? ''
  const setTab = (t: Tab) => {
    if (t === tab) return
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    setDir(TABS.findIndex((x) => x.id === t) > TABS.findIndex((x) => x.id === tab) ? 1 : -1)
    setTabState(t)
    if (t === 'activity') setSeen(newest)
  }
  const backgroundedAt = useRef<number | null>(null)

  // If the keystore lost the PIN (e.g. restored from backup), ask for a new one instead of locking forever.
  useEffect(() => {
    if (ready && prefs.pinDone) void hasPin().then((ok) => !ok && set({ pinDone: false }))
  }, [ready, prefs.pinDone, set])

  // Re-lock after a minute in the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') backgroundedAt.current = Date.now()
      if (s === 'active' && backgroundedAt.current && Date.now() - backgroundedAt.current > RELOCK_AFTER_MS) setUnlocked(false)
    })
    return () => sub.remove()
  }, [])

  if (!ready) return <View style={{ backgroundColor: p.bg, flex: 1 }} />
  if (!prefs.welcomed) return <WelcomeStep />
  // Only during first run: people who set up before the language step existed aren't sent back to it.
  if (!prefs.languageDone && !prefs.profileDone) return <LanguageStep />
  if (!prefs.profileDone) return <ProfileStep />
  if (!prefs.pinDone) return <CreatePinStep onCreated={() => setUnlocked(true)} />
  if (!unlocked) return <LockScreen onUnlock={() => setUnlocked(true)} />
  if (!prefs.biometricAsked) return <BiometricStep />
  if (!account || !owner) return <ConnectStep />

  if (vault.isPending)
    return (
      <Screen>
        <View style={{ alignItems: 'center', gap: 12, paddingTop: 120 }}>
          <ActivityIndicator color={p.primary} />
          <Txt variant="muted">Reading your vault from Solana…</Txt>
        </View>
      </Screen>
    )
  if (vault.isError)
    return (
      <Screen>
        <Txt variant="h2">Couldn&apos;t reach SpeakPay</Txt>
        <Txt variant="muted">{formatError(vault.error)}</Txt>
        <Button onPress={() => void vault.refetch()} title="Try again" />
      </Screen>
    )

  const data = vault.data
  if (!data.vault)
    return (
      <Screen>
        <RulesStep />
      </Screen>
    )
  if (data.vault_funds_lamports === 0 && data.vault.tx_count === 0)
    return (
      <Screen>
        <FundsStep data={data} />
      </Screen>
    )

  const refresh = () => void vault.refetch()
  const tabStrings = getStrings(prefs.language).tabs
  const title = tab === 'speak' ? tabStrings.speak : tab === 'activity' ? tabStrings.activity : tabStrings.vault
  return (
    <>
      <Screen footer={<Dock newActivity={!!newest && newest > seen && tab !== 'activity'} onTab={setTab} tab={tab} />} header={<Header onProfile={() => setDrawer(true)} title={title} />}>
        <Animated.View entering={(dir > 0 ? FadeInRight : FadeInLeft).duration(300)} key={tab} style={{ gap: 16 }}>
          {tab === 'speak' ? (
            <SpeakScreen data={data} onGoToVault={() => setTab('vault')} onRun={refresh} onViewAll={() => setTab('activity')} owner={owner} recent={feed.rows} />
          ) : tab === 'activity' ? (
            <ActivityScreen error={feed.error} live={feed.live} rows={feed.rows} />
          ) : (
            <VaultScreen data={data} onChanged={refresh} />
          )}
        </Animated.View>
      </Screen>
      <SettingsDrawer onClose={() => setDrawer(false)} onLock={() => setUnlocked(false)} open={drawer} />
    </>
  )
}
