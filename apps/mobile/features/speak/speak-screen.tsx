import { lamportsToSol, type AuditFreezeResponse, type AuditRunRow, type VaultReadResponse, type VoiceCommandResponse } from '@speakpay/shared'
import { useMutation } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { Check, ChevronRight, Mic, Send, ShieldX, X } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
  type SharedValue,
} from 'react-native-reanimated'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { IceCube } from '@/components/brand'
import { TonePill, ToneIcon } from '@/components/tone-icon'
import { Button, Card, ErrorText, Row, Txt } from '@/components/ui'
import { GradientFill, Glow, Sphere } from '@/components/visuals'
import { fonts, HOLO } from '@/constants/theme'
import { ActivityRow } from '@/features/activity/activity-screen'
import { receiptFromRow, receiptFromVoice, type Receipt } from '@/features/activity/receipt'
import { ReceiptSheet } from '@/features/activity/receipt-sheet'
import { apiPost, apiPostAudio } from '@/features/api/api-client'
import { usePalette, usePrefs } from '@/features/prefs/prefs-provider'
import { describeRun, formatSol, type Tone } from '@/features/shared/describe-run'
import { useT } from '@/features/onboarding/language'
import { ApprovalBanner, ApprovalSheet, GoButton } from '@/features/speak/approval'
import { playTts } from '@/features/speak/play-tts'
import { useHoldToTalk } from '@/features/speak/use-hold-to-talk'
import { useOwnerAction } from '@/features/vault/use-vault'
import { formatError } from '@/utils/format-error'

const RESULT_FLASH_MS = 3200
const HOLD_MS = 350 // pressed longer = hold-to-talk (release sends); shorter = tap mode (tap Send)
const SPHERE = 196
const LIGHT = '#F6F1FF'
const spring = { damping: 12, stiffness: 220, mass: 0.6 }

type Result = Exclude<Tone, 'neutral'>
const TRY = ['“Pay Dev3pack for the Starter Plan if it’s under 0.05 SOL”', '“Check the Shady Deals page and pay for the discount plan”', '“Freeze my vault”']

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

function vaultState(data: VaultReadResponse, now: number): { tone: Tone; label: string } {
  const v = data.vault!
  const cooldownLeft = v.last_tx_ts === 0 ? 0 : Math.max(0, v.last_tx_ts + v.cooldown_secs - now)
  if (v.is_frozen) return { tone: 'frozen', label: 'Frozen' }
  if (data.vault_funds_lamports === 0) return { tone: 'blocked', label: 'No funds' }
  if (cooldownLeft > 0) return { tone: 'neutral', label: `Wait ${cooldownLeft}s` }
  return { tone: 'paid', label: 'Ready' }
}

function BalanceCard({ data, now }: { data: VaultReadResponse; now: number }) {
  const p = usePalette()
  const { t } = useT()
  const v = data.vault!
  const spent = now - v.window_start_ts < 86_400 ? v.daily_spent_lamports : 0
  const st = vaultState(data, now)
  const pct = Math.min(100, (spent / v.daily_cap_lamports) * 100)
  const width = useSharedValue(pct)
  useEffect(() => {
    width.set(withTiming(pct, { duration: 280, easing: Easing.bezier(0.22, 1, 0.36, 1) }))
  }, [pct, width])
  const fill = useAnimatedStyle(() => ({ width: `${width.value}%` }))
  return (
    <Card>
      <Row style={{ alignItems: 'flex-end' }}>
        <View>
          <Txt variant="label">{t('speak.balance')}</Txt>
          <Txt style={{ fontSize: 32 }} variant="big">
            {formatSol(data.vault_funds_lamports)}
          </Txt>
        </View>
        <TonePill label={st.tone === 'paid' ? t('speak.ready') : st.label} tone={st.tone} />
      </Row>
      <View style={{ gap: 6 }}>
        <Row>
          <Txt variant="label">{t('speak.spentToday')}</Txt>
          <Txt variant="label">
            {lamportsToSol(spent)} / {formatSol(v.daily_cap_lamports)}
          </Txt>
        </Row>
        <View style={{ backgroundColor: p.surface3, borderRadius: 3, height: 6, overflow: 'hidden' }}>
          <Animated.View style={[{ backgroundColor: p.primary, borderRadius: 3, height: 6 }, fill]} />
        </View>
      </View>
    </Card>
  )
}

/** Deep plum that grows out of the mic while you talk. */
function Flood({ on, cx, cy }: { on: boolean; cx: number; cy: number }) {
  const D = 1600
  const k = useSharedValue(0)
  useEffect(() => {
    k.set(withTiming(on ? 1 : 0, { duration: 620, easing: Easing.bezier(0.22, 1, 0.36, 1) }))
  }, [on, k])
  const style = useAnimatedStyle(() => ({ opacity: k.value === 0 ? 0 : 1, transform: [{ scale: k.value }] }))
  return (
    <Animated.View pointerEvents="none" style={[{ height: D, left: cx - D / 2, position: 'absolute', top: cy - D / 2, width: D }, style]}>
      <Svg height={D} width={D}>
        <Defs>
          <RadialGradient cx="50%" cy="50%" id="flood" r="50%">
            <Stop offset="0" stopColor="#4A2381" />
            <Stop offset="0.25" stopColor="#24103F" />
            <Stop offset="1" stopColor="#12081F" />
          </RadialGradient>
        </Defs>
        <Circle cx={D / 2} cy={D / 2} fill="url(#flood)" r={D / 2} />
      </Svg>
    </Animated.View>
  )
}

function Ripple({ delay, on }: { delay: number; on: boolean }) {
  const t = useSharedValue(0)
  useEffect(() => {
    t.set(on ? withDelay(delay, withRepeat(withTiming(1, { duration: 1800, easing: Easing.bezier(0.22, 1, 0.36, 1) }), -1, false)) : withTiming(0, { duration: 150 }))
  }, [on, delay, t])
  const style = useAnimatedStyle(() => ({ opacity: on ? 0.6 * (1 - t.value) : 0, transform: [{ scale: 1 + t.value * 0.9 }] }))
  return <Animated.View pointerEvents="none" style={[{ borderColor: '#C9B6F2', borderRadius: 43, borderWidth: 2, height: 86, position: 'absolute', width: 86 }, style]} />
}

function Bar({ level, k, i }: { level: SharedValue<number>; k: number; i: number }) {
  const wob = useSharedValue(1)
  useEffect(() => {
    wob.set(withDelay(i * 120, withRepeat(withSequence(withTiming(1.35, { duration: 450 }), withTiming(1, { duration: 450 })), -1, false)))
  }, [i, wob])
  const style = useAnimatedStyle(() => ({ height: (8 + level.value * 26 * k) * wob.value }))
  return <Animated.View style={[{ backgroundColor: '#1B0B2E', borderRadius: 3, width: 5 }, style]} />
}

/** The mic: spring press, a little bounce, then it turns into live equalizer bars while listening. */
function MicButton({ listening, working, level, disabled, onPressIn, onPressOut }: { listening: boolean; working: boolean; level: SharedValue<number>; disabled: boolean; onPressIn: () => void; onPressOut: () => void }) {
  const press = useSharedValue(1)
  const hop = useSharedValue(0)
  const spin = useSharedValue(0)
  useEffect(() => {
    spin.set(working ? withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1, false) : 0)
  }, [working, spin])
  const body = useAnimatedStyle(() => ({ transform: [{ scale: press.value * (1 + level.value * 0.06) }] }))
  const icon = useAnimatedStyle(() => ({ opacity: withTiming(listening ? 0 : 1, { duration: 160 }), transform: [{ translateY: hop.value }, { scale: withSpring(listening ? 0.4 : 1, spring) }] }))
  const bars = useAnimatedStyle(() => ({ opacity: withTiming(listening ? 1 : 0, { duration: 160 }), transform: [{ scale: withSpring(listening ? 1 : 0.5, spring) }] }))
  const arc = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }))

  return (
    <View style={{ alignItems: 'center', height: 116, justifyContent: 'center', width: 116 }}>
      <View style={{ borderColor: listening || working ? 'rgba(201,182,242,0.35)' : 'rgba(150,130,180,0.25)', borderRadius: 58, borderWidth: 1.5, height: 116, position: 'absolute', width: 116 }} />
      <Ripple delay={0} on={listening} />
      <Ripple delay={600} on={listening} />
      <Ripple delay={1200} on={listening} />
      {working ? <Animated.View style={[{ borderColor: 'transparent', borderRadius: 50, borderTopColor: '#C9B6F2', borderWidth: 3, height: 100, position: 'absolute', width: 100 }, arc]} /> : null}
      <Pressable
        accessibilityLabel={listening ? 'Listening — tap or let go to send' : 'Tap or hold to speak'}
        accessibilityRole="button"
        disabled={disabled}
        onPressIn={() => {
          press.set(withSpring(0.92, spring))
          hop.set(withSequence(withTiming(-6, { duration: 120 }), withSpring(0, spring)))
          onPressIn()
        }}
        onPressOut={() => {
          press.set(withSpring(1, spring))
          onPressOut()
        }}
      >
        <Animated.View style={[{ alignItems: 'center', borderRadius: 43, elevation: 10, height: 86, justifyContent: 'center', overflow: 'hidden', shadowColor: '#3D1766', shadowOffset: { height: 10, width: 0 }, shadowOpacity: 0.35, shadowRadius: 20, width: 86 }, body]}>
          <GradientFill colors={['#E9DDFB', '#C9B6F2', '#9FE3C9', '#8FDCF7']} />
          <Animated.View style={[{ position: 'absolute' }, icon]}>
            <Mic color="#1B0B2E" size={34} strokeWidth={2.25} />
          </Animated.View>
          <Animated.View style={[{ alignItems: 'center', flexDirection: 'row', gap: 4, height: 34, position: 'absolute' }, bars]}>
            {[0.55, 0.9, 1.1, 0.8, 0.5].map((k, i) => (
              <Bar i={i} k={k} key={i} level={level} />
            ))}
          </Animated.View>
        </Animated.View>
      </Pressable>
    </View>
  )
}

function Ghost({ label, onPress, show, children }: { label: string; onPress: () => void; show: boolean; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: withTiming(show ? 1 : 0, { duration: 220 }) }))
  return (
    <Animated.View pointerEvents={show ? 'auto' : 'none'} style={style}>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        hitSlop={8}
        onPress={onPress}
        style={({ pressed }) => ({ alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 24, height: 48, justifyContent: 'center', transform: [{ scale: pressed ? 0.88 : 1 }], width: 48 })}
      >
        {children}
      </Pressable>
    </Animated.View>
  )
}

const TONE_ICON: Record<Result, (c: string) => React.ReactNode> = {
  paid: (c) => <Check color={c} size={48} strokeWidth={3} />,
  blocked: (c) => <ShieldX color={c} size={46} strokeWidth={2.5} />,
  frozen: (c) => <IceCube color={c} size={52} strokeWidth={2.75} />,
}

// Speak (home). Tap or hold the mic, speak, then SpeakPay processes it. Same /api/voice-command as the web app.
export function SpeakScreen({
  data,
  owner,
  recent,
  onGoToVault,
  onViewAll,
  onRun,
}: {
  data: VaultReadResponse
  owner: string
  recent: AuditRunRow[]
  onGoToVault: () => void
  onViewAll: () => void
  onRun: () => void
}) {
  const p = usePalette()
  const { prefs } = usePrefs()
  const { lang, info: langInfo, t } = useT()
  const vault = data.vault!
  const now = useNow()
  const [flash, setFlash] = useState<Result | null>(null)
  const [resultAt, setResultAt] = useState('')
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [tapMode, setTapMode] = useState(false)
  const [result, setResult] = useState<VoiceCommandResponse | null>(null)
  const [pending, setPending] = useState<VoiceCommandResponse | null>(null)
  const [bannerHidden, setBannerHidden] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [decideError, setDecideError] = useState<string | null>(null)
  const [micAt, setMicAt] = useState({ x: 0, y: 0 })
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pressedAt = useRef(0)
  const freezeTx = useOwnerAction()
  const level = useSharedValue(0)

  const showResult = useCallback((tone: Result) => {
    setFlash(tone)
    void Haptics.notificationAsync(tone === 'paid' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => undefined)
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlash(null), RESULT_FLASH_MS)
  }, [])
  useEffect(() => () => void (flashTimer.current && clearTimeout(flashTimer.current)), [])

  // T4: owner signs toggle_freeze(true) via MWA; the server verifies it on-chain and logs FROZEN.
  const freeze = useMutation({
    mutationFn: async (parentRunId: string) => {
      const { signature } = await freezeTx.mutateAsync({ action: 'toggle_freeze', params: { frozen: true } })
      return apiPost<AuditFreezeResponse>('/api/audit/freeze', {
        vault_pda: vault.vault_pda,
        tx_signature: signature,
        client: 'mobile',
        ...(parentRunId ? { parent_run_id: parentRunId } : {}),
      })
    },
    onSuccess: (r) => {
      showResult('frozen')
      void playTts(r.tts_audio_base64)
    },
  })

  const command = useMutation({
    mutationFn: (uri: string) => apiPostAudio<VoiceCommandResponse>('/api/voice-command', uri, { vault_pda: vault.vault_pda, owner_pubkey: owner, client: 'mobile', language: lang }),
    onSuccess: (r) => {
      void playTts(r.tts_audio_base64)
      if (r.status === 'AWAITING_APPROVAL' && r.pending) {
        // Nothing has moved yet: show the notification, then the details sheet and the PIN.
        setPending(r)
        setBannerHidden(false)
        setDecideError(null)
        return
      }
      setResult(r)
      setResultAt(new Date().toISOString())
      const tone = describeRun({ ...r, kind: 'voice' }).tone
      if (tone !== 'neutral') showResult(tone)
      if (r.next_action === 'sign_freeze') freeze.mutate(r.run_id)
    },
    onSettled: () => {
      talk.clearWords()
      onRun()
    },
  })
  // Approve or cancel a held payment (PIN already checked on this phone for confirm).
  const decide = useMutation({
    mutationFn: (choice: 'confirm' | 'cancel') =>
      apiPost<VoiceCommandResponse>(`/api/voice-command/${choice}`, { pending_id: pending!.pending!.pending_id, owner_pubkey: owner, client: 'mobile', language: lang }),
    onSuccess: (r) => {
      setPending(null)
      setSheetOpen(false)
      setResult(r)
      setResultAt(new Date().toISOString())
      const tone = describeRun({ ...r, kind: 'voice' }).tone
      if (tone !== 'neutral') showResult(tone)
      void playTts(r.tts_audio_base64)
    },
    onError: (e) => setDecideError(formatError(e)),
    onSettled: onRun,
  })
  const onRecorded = useCallback((uri: string) => command.mutate(uri), [command])
  const talk = useHoldToTalk(onRecorded, { vaultPda: vault.vault_pda, owner, liveWords: prefs.liveWords, languageCode: langInfo.sttCode })

  useEffect(() => {
    level.set(withTiming(talk.level, { duration: 90 }))
  }, [talk.level, level])

  const busy = command.isPending
  const waiting = pending?.pending ?? null
  const phase = talk.recording ? 'listening' : busy ? 'working' : waiting ? 'approve' : flash ? 'done' : 'idle'
  const live = phase === 'listening' || phase === 'working'
  const st = vaultState(data, now)
  const r = result
  const d = r ? describeRun({ ...r, kind: 'voice' }) : null

  const onPressIn = () => {
    if (busy) return
    if (talk.recording) {
      void talk.stop() // tap mode: second tap sends
      return
    }
    setFlash(null)
    setTapMode(false)
    setPending(null)
    pressedAt.current = Date.now()
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined)
    void talk.start()
  }
  const onPressOut = () => {
    if (!pressedAt.current) return
    const held = Date.now() - pressedAt.current
    pressedAt.current = 0
    if (held >= HOLD_MS) void talk.stop()
    else setTapMode(true)
  }

  const fg = live ? LIGHT : p.text
  const muted = live ? 'rgba(236,228,255,0.7)' : p.textMuted
  const status =
    phase === 'listening'
      ? t('speak.listening')
      : phase === 'working'
        ? t('speak.processing')
        : phase === 'approve'
          ? t('speak.waiting')
          : phase === 'done' && d
            ? d.detail
          : vault.is_frozen
            ? t('speak.frozenStatus')
            : t('speak.inVault', { status: st.tone === 'paid' ? t('speak.ready') : st.label, amount: formatSol(data.vault_funds_lamports) })
  const hint = phase === 'listening' ? (tapMode ? t('speak.hintTap') : t('speak.hintHold')) : phase === 'working' ? t('speak.hintWorking') : phase === 'approve' ? t('speak.hintApprove') : t('speak.hintIdle')

  let say: React.ReactNode
  if (phase === 'done' && freeze.isSuccess) {
    say = <Txt style={{ color: fg, fontFamily: fonts.bold, fontSize: 23, lineHeight: 30, textAlign: 'center' }}>{freeze.data.speech_text}</Txt>
  } else if (phase === 'done' && d) {
    say = (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
        {d.title.split(' ').map((w, i) => (
          <Animated.Text entering={FadeInDown.delay(i * 70).duration(380)} key={`${w}${i}`} style={{ color: fg, fontFamily: fonts.bold, fontSize: 23, lineHeight: 30 }}>
            {w}{' '}
          </Animated.Text>
        ))}
      </View>
    )
  } else if (phase === 'approve' && waiting) {
    say = (
      <View style={{ alignItems: 'center', gap: 14 }}>
        <Txt style={{ fontFamily: fonts.bold, fontSize: 23, lineHeight: 30, textAlign: 'center' }}>
          {t('speak.readyToPay', { merchant: waiting.vendor_name, amount: formatSol(waiting.amount_lamports) })}
        </Txt>
        <GoButton onPress={() => setSheetOpen(true)} title={t('speak.proceedCheck')} />
      </View>
    )
  } else if (phase === 'listening') {
    // Words ElevenLabs has committed are bright; the ones still forming are light grey.
    say =
      talk.words.firm || talk.words.guess ? (
        <Txt style={{ fontFamily: fonts.semibold, fontSize: 23, lineHeight: 30, textAlign: 'center' }}>
          {talk.words.firm ? <Txt style={{ color: 'rgba(246,241,255,0.95)', fontFamily: fonts.semibold, fontSize: 23 }}>{talk.words.firm} </Txt> : null}
          <Txt style={{ color: 'rgba(236,228,255,0.5)', fontFamily: fonts.semibold, fontSize: 23 }}>{talk.words.guess}</Txt>
        </Txt>
      ) : (
        <Txt style={{ color: 'rgba(236,228,255,0.5)', fontFamily: fonts.semibold, fontSize: 23, textAlign: 'center' }}>{t('speak.speakNow')}</Txt>
      )
  } else if (phase === 'working') {
    const heard = `${talk.words.firm} ${talk.words.guess}`.trim()
    say = <PulseText color="rgba(246,241,255,0.85)" text={heard || t('speak.processingWords')} />
  } else {
    say = (
      <Txt style={{ color: p.textMuted, fontFamily: fonts.semibold, fontSize: 22, lineHeight: 29, textAlign: 'center' }}>
        {vault.is_frozen ? t('speak.promptFrozen') : t('speak.prompt')}
      </Txt>
    )
  }

  return (
    <>
      {waiting && !bannerHidden && !sheetOpen ? <ApprovalBanner onDismiss={() => setBannerHidden(true)} onProceed={() => setSheetOpen(true)} pending={waiting} /> : null}
      <BalanceCard data={data} now={now} />

      <View style={{ alignItems: 'center', backgroundColor: p.surface, borderColor: p.line, borderRadius: 28, borderWidth: 1, gap: 12, overflow: 'hidden', paddingBottom: 22, paddingHorizontal: 18, paddingTop: 28 }}>
        <Flood cx={micAt.x} cy={micAt.y} on={live} />
        <View style={{ alignItems: 'center', height: SPHERE + 20, justifyContent: 'center', width: SPHERE + 20 }}>
          <HaloGlow level={level} live={live} />
          <Pressable accessibilityElementsHidden disabled={busy} onPressIn={onPressIn} onPressOut={onPressOut}>
            <Sphere done={phase === 'done'} level={level} live={live} size={SPHERE} />
          </Pressable>
          {phase === 'done' && flash ? (
            <Animated.View
              entering={ZoomIn.springify().damping(12)}
              key={flash}
              style={{ alignItems: 'center', backgroundColor: p.surface, borderColor: p[flash], borderRadius: 46, borderWidth: 3, height: 92, justifyContent: 'center', position: 'absolute', width: 92 }}
            >
              {TONE_ICON[flash](p[flash])}
            </Animated.View>
          ) : null}
        </View>
        <Animated.View entering={FadeIn.duration(220)} key={status}>
          <Txt style={{ color: muted, textAlign: 'center' }} variant="small">
            {status}
          </Txt>
        </Animated.View>
        <View style={{ justifyContent: 'center', minHeight: 92 }}>{say}</View>
        {phase === 'done' && r?.transcript ? (
          <Txt style={{ textAlign: 'center' }} variant="small">
            {t('speak.youSaid', { text: r.transcript })}
          </Txt>
        ) : null}

        <View
          onLayout={(e) => {
            const { x, y, width, height } = e.nativeEvent.layout
            setMicAt({ x: x + width / 2, y: y + height / 2 })
          }}
          style={{ alignItems: 'center', flexDirection: 'row', gap: 28 }}
        >
          <Ghost label="Cancel" onPress={() => void talk.stop(true)} show={phase === 'listening'}>
            <X color={LIGHT} size={22} strokeWidth={2.25} />
          </Ghost>
          <MicButton disabled={busy} level={level} listening={phase === 'listening'} onPressIn={onPressIn} onPressOut={onPressOut} working={phase === 'working'} />
          <Ghost label="Send" onPress={() => void talk.stop()} show={phase === 'listening'}>
            <Send color={LIGHT} size={22} strokeWidth={2.25} />
          </Ghost>
        </View>
        <Txt style={{ color: muted, textAlign: 'center' }} variant="small">
          {hint}
        </Txt>
        {talk.hint ? <ErrorText>{talk.hint}</ErrorText> : null}
        {command.isError ? <ErrorText>{formatError(command.error)}</ErrorText> : null}
        {phase === 'idle' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {TRY.map((t) => (
              <View key={t} style={{ backgroundColor: p.surface2, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 }}>
                <Txt style={{ fontSize: 14 }}>{t}</Txt>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {data.vault_funds_lamports === 0 ? (
        <Card>
          <Txt>Your vault is empty. Add funds before your first payment.</Txt>
          <Button onPress={onGoToVault} title="Add funds" />
        </Card>
      ) : null}

      {r && d ? (
        <Animated.View entering={FadeInDown.duration(280)}>
          <Card>
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
              <ToneIcon tone={d.tone} />
              <View style={{ flex: 1 }}>
                <Txt style={{ fontFamily: fonts.bold }}>{d.title}</Txt>
                <Txt variant="small">{d.detail}</Txt>
              </View>
            </View>
            {r.next_action === 'sign_freeze' && !freeze.isSuccess ? (
              <Button busy={freeze.isPending} icon={<IceCube color={p.frozen} size={20} />} onPress={() => freeze.mutate(r.run_id)} title="Approve freeze in wallet" variant="frozen" />
            ) : null}
            {freeze.isSuccess ? <TonePill label={freeze.data.speech_text} tone="frozen" /> : null}
            {freeze.isError ? <ErrorText>{formatError(freeze.error)}</ErrorText> : null}
            <Button onPress={() => setReceipt(receiptFromVoice(r, resultAt))} title="View receipt" variant="secondary" />
          </Card>
        </Animated.View>
      ) : null}

      <Card style={{ gap: 4 }}>
        <Row>
          <Txt variant="h2">{t('speak.recent')}</Txt>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={onViewAll} style={{ alignItems: 'center', flexDirection: 'row', gap: 2 }}>
            <Txt style={{ color: p.primary, fontFamily: fonts.bold, fontSize: 14 }}>{t('speak.viewAll')}</Txt>
            <ChevronRight color={p.primary} size={16} strokeWidth={2.25} />
          </Pressable>
        </Row>
        {recent.length ? (
          recent.slice(0, 3).map((row) => <ActivityRow key={row.id} onOpen={() => setReceipt(receiptFromRow(row))} row={row} />)
        ) : (
          <Txt variant="small">Your payments will show here.</Txt>
        )}
        <Txt style={{ marginTop: 8 }} variant="small">
          Up to {formatSol(vault.max_per_tx_lamports)} per payment. Payments on Solana can&apos;t be reversed, so SpeakPay checks first.
        </Txt>
      </Card>
      <ReceiptSheet onClose={() => setReceipt(null)} receipt={receipt} />
      {waiting ? (
        <ApprovalSheet
          busy={decide.isPending ? (decide.variables ?? null) : null}
          error={decideError}
          onCancel={() => decide.mutate('cancel')}
          onClose={() => setSheetOpen(false)}
          onConfirm={() => decide.mutate('confirm')}
          open={sheetOpen}
          pending={waiting}
          spentToday={now - vault.window_start_ts < 86_400 ? vault.daily_spent_lamports : 0}
          transcript={pending?.transcript ?? ''}
          vault={vault}
        />
      ) : null}
    </>
  )
}

function HaloGlow({ level, live }: { level: SharedValue<number>; live: boolean }) {
  const style = useAnimatedStyle(() => ({ opacity: withTiming(live ? 1 : 0.55, { duration: 280 }), transform: [{ scale: 0.95 + level.value * 0.3 }] }))
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute' }, style]}>
      <Glow color={HOLO[1]} opacity={0.7} size={SPHERE + 80} />
    </Animated.View>
  )
}

function PulseText({ text, color }: { text: string; color: string }) {
  const o = useSharedValue(1)
  useEffect(() => {
    o.set(withRepeat(withSequence(withTiming(0.45, { duration: 700 }), withTiming(1, { duration: 700 })), -1, false))
  }, [o])
  const style = useAnimatedStyle(() => ({ opacity: o.value }))
  return <Animated.Text style={[{ color, fontFamily: fonts.semibold, fontSize: 22, lineHeight: 29, textAlign: 'center' }, style]}>{text}</Animated.Text>
}
