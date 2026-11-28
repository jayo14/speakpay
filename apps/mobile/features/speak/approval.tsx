import { explorerAddressUrl, type PendingPayment, type VaultState } from '@speakpay/shared'
import * as Haptics from 'expo-haptics'
import * as WebBrowser from 'expo-web-browser'
import { BellRing, ExternalLink, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'
import Animated, { FadeIn, SlideInUp } from 'react-native-reanimated'
import { Sheet } from '@/components/sheet'
import { Button, ErrorText, Row, Txt } from '@/components/ui'
import { fonts } from '@/constants/theme'
import { biometricUnlock } from '@/features/lock/biometrics'
import { checkPin } from '@/features/lock/pin'
import { PinPad } from '@/features/lock/pin-pad'
import { usePalette, usePrefs } from '@/features/prefs/prefs-provider'
import { useT } from '@/features/onboarding/language'
import { formatSol } from '@/features/shared/describe-run'

function useSecondsLeft(expiresAt: string) {
  const [left, setLeft] = useState(() => Math.max(0, Math.round((Date.parse(expiresAt) - Date.now()) / 1000)))
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, Math.round((Date.parse(expiresAt) - Date.now()) / 1000))), 1000)
    return () => clearInterval(id)
  }, [expiresAt])
  return left
}
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`

/** Green Proceed button (the only green button in the app: it moves money). */
export function GoButton({ title, onPress, disabled, busy }: { title: string; onPress: () => void; disabled?: boolean; busy?: boolean }) {
  const p = usePalette()
  const fg = p.bg === '#0F0A16' ? '#0F0A16' : '#FFFFFF'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: !!busy, disabled: !!disabled }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: p.paid,
        borderRadius: 999,
        flexDirection: 'row',
        gap: 8,
        justifyContent: 'center',
        minHeight: 52,
        opacity: disabled ? 0.45 : 1,
        paddingHorizontal: 20,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      })}
    >
      {busy ? <ActivityIndicator color={fg} /> : null}
      <Txt style={{ color: fg, fontFamily: fonts.bold, fontSize: 16 }}>{title}</Txt>
    </Pressable>
  )
}

/** In-app notification: a verified payment is waiting. Proceed opens the details sheet. */
export function ApprovalBanner({ pending, onProceed, onDismiss }: { pending: PendingPayment; onProceed: () => void; onDismiss: () => void }) {
  const p = usePalette()
  const { t } = useT()
  const left = useSecondsLeft(pending.expires_at)
  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined)
  }, [pending.pending_id])
  return (
    <Animated.View
      accessibilityLiveRegion="assertive"
      entering={SlideInUp.springify().damping(14)}
      style={{
        alignItems: 'center',
        backgroundColor: p.surface,
        borderColor: p.line,
        borderRadius: 20,
        borderWidth: 1,
        elevation: 10,
        flexDirection: 'row',
        gap: 10,
        padding: 12,
        shadowColor: '#1B0B2E',
        shadowOffset: { height: 10, width: 0 },
        shadowOpacity: 0.18,
        shadowRadius: 20,
      }}
    >
      <View style={{ alignItems: 'center', backgroundColor: p.paidSoft, borderRadius: 20, height: 40, justifyContent: 'center', width: 40 }}>
        <BellRing color={p.paid} size={20} strokeWidth={2.25} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt numberOfLines={2} style={{ fontFamily: fonts.bold }}>
          {t('speak.readyToPay', { merchant: pending.vendor_name, amount: formatSol(pending.amount_lamports) })}
        </Txt>
        <Txt variant="small">{left > 0 ? t('approve.barSub', { time: mmss(left) }) : t('approve.expiredShort')}</Txt>
      </View>
      <GoButton disabled={left === 0} onPress={onProceed} title={t('approve.proceed')} />
      <Pressable accessibilityLabel="Hide" accessibilityRole="button" hitSlop={10} onPress={onDismiss}>
        <X color={p.textMuted} size={18} strokeWidth={2} />
      </Pressable>
    </Animated.View>
  )
}

function KV({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Txt style={{ width: 104 }} variant="muted">
        {k}
      </Txt>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  )
}

/**
 * Bottom sheet: where the money goes and why. Proceed → PIN (or fingerprint) → pay.
 * `onConfirm` runs only after the owner's PIN or fingerprint has been checked on this phone.
 */
export function ApprovalSheet({
  pending,
  transcript,
  vault,
  spentToday,
  open,
  busy,
  error,
  onConfirm,
  onCancel,
  onClose,
}: {
  pending: PendingPayment
  transcript: string
  vault: VaultState
  spentToday: number
  open: boolean
  busy: 'confirm' | 'cancel' | null
  error: string | null
  onConfirm: () => void
  onCancel: () => void
  onClose: () => void
}) {
  const p = usePalette()
  const { prefs } = usePrefs()
  const { t } = useT()
  const left = useSecondsLeft(pending.expires_at)
  const [step, setStep] = useState<'details' | 'pin'>('details')
  const [errorKey, setErrorKey] = useState(0)
  const [pinMsg, setPinMsg] = useState<string | null>(null)
  const leftToday = Math.max(0, vault.daily_cap_lamports - spentToday)

  const close = () => {
    if (busy) return
    setStep('details')
    setPinMsg(null)
    onClose()
  }
  const askBiometric = async () => {
    if (await biometricUnlock(`Pay ${formatSol(pending.amount_lamports)} to ${pending.vendor_name}`)) onConfirm()
  }

  return (
    <Sheet onClose={close} open={open}>
      {step === 'details' ? (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 16 }}>
          <Row>
            <Txt variant="label">{t('approve.title')}</Txt>
            <Pressable accessibilityLabel="Close" accessibilityRole="button" hitSlop={10} onPress={close}>
              <X color={p.text} size={20} strokeWidth={2} />
            </Pressable>
          </Row>
          <View style={{ alignItems: 'center', gap: 2, paddingVertical: 6 }}>
            <Txt variant="label">{t('approve.youPay')}</Txt>
            <Txt variant="big">{formatSol(pending.amount_lamports)}</Txt>
            <Txt style={{ fontFamily: fonts.bold, fontSize: 17, textAlign: 'center' }}>
              {pending.vendor_name}
              {pending.plan_name ? ` · ${pending.plan_name}` : ''}
            </Txt>
          </View>
          <KV k={t('approve.toWallet')}>
            <Txt selectable variant="mono">
              {pending.recipient_pubkey}
            </Txt>
            <Pressable onPress={() => void WebBrowser.openBrowserAsync(explorerAddressUrl(pending.recipient_pubkey))} style={{ alignItems: 'center', flexDirection: 'row', gap: 4, marginTop: 4 }}>
              <Txt style={{ color: p.primary, fontFamily: fonts.semibold }}>View on Explorer</Txt>
              <ExternalLink color={p.primary} size={14} strokeWidth={2} />
            </Pressable>
          </KV>
          <KV k={t('approve.page')}>
            <Txt>{pending.target_url.replace(/^https?:\/\//, '')}</Txt>
            <Txt variant="small">{t('approve.noHidden')}</Txt>
          </KV>
          {pending.terms_summary ? (
            <KV k={t('approve.terms')}>
              <Txt>{pending.terms_summary}</Txt>
            </KV>
          ) : null}
          {transcript ? (
            <KV k={t('approve.youSaidLabel')}>
              <Txt>“{transcript}”</Txt>
            </KV>
          ) : null}
          <KV k={t('approve.limits')}>
            <Txt>
              {t('approve.limitsValue', { max: formatSol(vault.max_per_tx_lamports), left: formatSol(leftToday) })}
            </Txt>
          </KV>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <GoButton disabled={left === 0} onPress={() => setStep('pin')} title={left === 0 ? t('approve.expired') : t('approve.proceedPay', { amount: formatSol(pending.amount_lamports) })} />
          <Button busy={busy === 'cancel'} onPress={onCancel} title={t('approve.cancel')} variant="secondary" />
          <Txt style={{ textAlign: 'center' }} variant="small">
            {left > 0 ? t('approve.nothingSentPin', { time: mmss(left) }) : t('approve.expiredLong')}
          </Txt>
        </Animated.View>
      ) : (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 16 }}>
          <Row>
            <Pressable accessibilityRole="button" disabled={!!busy} hitSlop={10} onPress={() => setStep('details')}>
              <Txt style={{ color: p.primary, fontFamily: fonts.semibold }}>{t('approve.back')}</Txt>
            </Pressable>
            <Txt variant="small">{left > 0 ? mmss(left) : 'Expired'}</Txt>
          </Row>
          <View style={{ alignItems: 'center', gap: 4 }}>
            <Txt variant="h2">{t('approve.pinTitle')}</Txt>
            <Txt style={{ textAlign: 'center' }} variant="muted">
              {formatSol(pending.amount_lamports)} to {pending.vendor_name}
            </Txt>
          </View>
          {busy === 'confirm' ? (
            <View style={{ alignItems: 'center', gap: 10, paddingVertical: 40 }}>
              <ActivityIndicator color={p.paid} size="large" />
              <Txt variant="muted">{t('approve.paying')}</Txt>
            </View>
          ) : (
            <PinPad
              disabled={left === 0}
              errorKey={errorKey}
              onBiometric={prefs.biometric ? () => void askBiometric() : undefined}
              onComplete={async (pin) => {
                const r = await checkPin(pin)
                if (r.ok) {
                  setPinMsg(null)
                  return onConfirm()
                }
                setErrorKey((k) => k + 1)
                setPinMsg(r.lockedForMs > 0 ? `Too many tries. Wait ${Math.ceil(r.lockedForMs / 1000)} seconds.` : `Wrong PIN. ${r.attemptsLeft} ${r.attemptsLeft === 1 ? 'try' : 'tries'} left.`)
              }}
            />
          )}
          {pinMsg ? <ErrorText>{pinMsg}</ErrorText> : null}
          {error ? <ErrorText>{error}</ErrorText> : null}
        </Animated.View>
      )}
    </Sheet>
  )
}
