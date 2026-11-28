import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import * as Haptics from 'expo-haptics'
import * as WebBrowser from 'expo-web-browser'
import { ChevronLeft, ChevronRight, Fingerprint, Wallet } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'
import { Avatar, LogoTile, SetupDots } from '@/components/brand'
import { PhantomLogo, SolflareLogo } from '@/components/wallet-logos'
import { LanguageChoices, LanguageNote } from '@/features/onboarding/language'
import { WelcomeArt } from '@/components/welcome-art'
import { Button, ErrorText, Row, Screen, Txt } from '@/components/ui'
import { AVATAR_COLORS, fonts, radius } from '@/constants/theme'
import { biometricsAvailable, biometricUnlock } from '@/features/lock/biometrics'
import { clearPin, savePin } from '@/features/lock/pin'
import { PinPad } from '@/features/lock/pin-pad'
import { usePalette, usePrefs } from '@/features/prefs/prefs-provider'
import { formatError } from '@/utils/format-error'

// First run: Welcome → Language → Profile → PIN → Fingerprint → Connect → Rules → Funds (7 dotted steps after Welcome).
export const SETUP_TOTAL = 7
const USERNAME_RE = /^[a-z0-9_]{3,20}$/

/** Back (to fix a mistake) · progress dots · optional Skip. */
export function StepHeader({ step, onBack, onSkip }: { step: number; onBack?: () => void; onSkip?: () => void }) {
  const p = usePalette()
  return (
    <Row style={{ minHeight: 44 }}>
      <View style={{ width: 56 }}>
        {onBack ? (
          <Pressable
            accessibilityLabel="Back"
            accessibilityRole="button"
            hitSlop={8}
            onPress={onBack}
            style={({ pressed }) => ({ alignItems: 'center', backgroundColor: p.surface2, borderRadius: 22, height: 44, justifyContent: 'center', transform: [{ scale: pressed ? 0.9 : 1 }], width: 44 })}
          >
            <ChevronLeft color={p.text} size={22} strokeWidth={2.25} />
          </Pressable>
        ) : null}
      </View>
      <SetupDots step={step} total={SETUP_TOTAL} />
      <View style={{ alignItems: 'flex-end', width: 56 }}>
        {onSkip ? (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={onSkip}>
            <Txt style={{ fontFamily: fonts.semibold }}>Skip</Txt>
          </Pressable>
        ) : null}
      </View>
    </Row>
  )
}

export function WelcomeStep() {
  const p = usePalette()
  const { set } = usePrefs()
  return (
    <Screen scroll={false}>
      <Row style={{ marginTop: 12 }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <LogoTile size={44} />
          <Txt style={{ fontFamily: fonts.bold, fontSize: 22 }}>SpeakPay</Txt>
        </View>
        <View style={{ backgroundColor: p.surface, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Txt style={{ fontFamily: fonts.semibold }} variant="small">
            Devnet
          </Txt>
        </View>
      </Row>
      <View style={{ flex: 1, gap: 24, justifyContent: 'center', paddingTop: 16 }}>
        <WelcomeArt />
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Txt style={{ fontSize: 40, letterSpacing: -1, lineHeight: 44, textAlign: 'center' }} variant="h1">
            Speak to pay.
          </Txt>
          <Txt style={{ maxWidth: 320, textAlign: 'center' }} variant="muted">
            Pay by voice, inside spending limits no AI can break.
          </Txt>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => set({ welcomed: true })}
        style={({ pressed }) => ({ alignItems: 'center', backgroundColor: p.text, borderRadius: 28, justifyContent: 'center', minHeight: 56, transform: [{ scale: pressed ? 0.96 : 1 }] })}
      >
        <Txt style={{ color: p.bg, fontFamily: fonts.bold, fontSize: 16 }}>Get started</Txt>
      </Pressable>
      <Txt style={{ textAlign: 'center' }} variant="small">
        No sign-up. Your wallet is your account.
      </Txt>
    </Screen>
  )
}

export function LanguageStep() {
  const { prefs, set } = usePrefs()
  return (
    <Screen>
      <StepHeader onBack={() => set({ welcomed: false })} step={1} />
      <View style={{ gap: 6 }}>
        <Txt variant="h1">Choose your language</Txt>
        <Txt variant="muted">You can change it any time in Settings.</Txt>
      </View>
      <LanguageChoices onChange={(language) => set({ language })} value={prefs.language} />
      <LanguageNote value={prefs.language} />
      <Button onPress={() => set({ languageDone: true })} title="Continue" />
    </Screen>
  )
}

export function ProfileStep() {
  const p = usePalette()
  const { prefs, set } = usePrefs()
  const [name, setName] = useState(prefs.username)
  const [avatar, setAvatar] = useState(prefs.avatar)
  const ok = USERNAME_RE.test(name)

  return (
    <Screen>
      <StepHeader onBack={() => set({ languageDone: false })} onSkip={() => set({ avatar, profileDone: true })} step={2} />
      <View style={{ gap: 6 }}>
        <Txt variant="h1">Choose a username</Txt>
        <Txt variant="muted">It&apos;s how SpeakPay greets you. No real name or email needed.</Txt>
      </View>
      <View style={{ alignItems: 'center', gap: 18, paddingVertical: 8 }}>
        <Animated.View entering={FadeIn.duration(200)} key={`${avatar}:${name.charAt(0)}`}>
          <Avatar color={avatar} size={96} username={name} />
        </Animated.View>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 12 }}>
          {AVATAR_COLORS.map((c) => (
            <Pressable
              accessibilityLabel={c.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: avatar === c.id }}
              key={c.id}
              onPress={() => setAvatar(c.id)}
              style={{ borderColor: avatar === c.id ? p.primary : 'transparent', borderRadius: 24, borderWidth: 2, padding: 2 }}
            >
              <View style={{ backgroundColor: c.bg, borderRadius: 18, height: 36, width: 36 }} />
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Txt variant="label">Username</Txt>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
          onChangeText={(t) => setName(t.toLowerCase().replace(/^@/, '').replace(/\s/g, ''))}
          placeholder="@username"
          placeholderTextColor={p.textMuted}
          style={{
            backgroundColor: p.surface2,
            borderColor: name && !ok ? p.blocked : p.line,
            borderRadius: radius.field,
            borderWidth: 1,
            color: p.text,
            fontFamily: fonts.regular,
            fontSize: 16,
            minHeight: 52,
            paddingHorizontal: 16,
          }}
          value={name}
        />
        <Txt variant="small">3–20 lowercase letters, numbers or _</Txt>
      </View>
      <Button disabled={!ok} onPress={() => set({ avatar, profileDone: true, username: name })} title="Continue" />
    </Screen>
  )
}

export function CreatePinStep({ onCreated }: { onCreated: () => void }) {
  const { set } = usePrefs()
  const [first, setFirst] = useState<string | null>(null)
  const [errorKey, setErrorKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <Screen>
      <StepHeader
        onBack={() => {
          setError(null)
          if (first) setFirst(null)
          else set({ profileDone: false })
        }}
        step={3}
      />
      <View style={{ gap: 6 }}>
        <Txt variant="h1">{first ? 'Confirm your PIN' : 'Create a 6-digit PIN'}</Txt>
        <Txt variant="muted">{first ? 'Enter it once more.' : 'You’ll use it to open SpeakPay on this phone.'}</Txt>
      </View>
      <View style={{ paddingTop: 24 }}>
        <PinPad
          disabled={busy}
          errorKey={errorKey}
          key={first ? 'confirm' : 'create'}
          onComplete={async (pin) => {
            if (!first) return setFirst(pin)
            if (pin !== first) {
              setError('Those PINs didn’t match. Try again.')
              setFirst(null)
              return setErrorKey((k) => k + 1)
            }
            setBusy(true)
            try {
              await savePin(pin)
              set({ pinDone: true })
              onCreated()
            } catch (e) {
              setError(formatError(e))
              setFirst(null)
            } finally {
              setBusy(false)
            }
          }}
        />
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  )
}

export function BiometricStep() {
  const p = usePalette()
  const { set } = usePrefs()
  const [available, setAvailable] = useState<boolean | null>(null)

  useEffect(() => {
    void biometricsAvailable().then((ok) => {
      setAvailable(ok)
      // No sensor or nothing enrolled: this optional step skips itself.
      if (!ok) set({ biometricAsked: true })
    })
  }, [set])

  if (available === null) return <Screen>{null}</Screen>

  return (
    <Screen>
      <StepHeader
        onBack={() => void clearPin().then(() => set({ pinDone: false }))}
        onSkip={() => set({ biometric: false, biometricAsked: true })}
        step={4}
      />
      <View style={{ alignItems: 'center', gap: 24, paddingVertical: 40 }}>
        <View style={{ alignItems: 'center', backgroundColor: p.primarySoft, borderRadius: 64, height: 128, justifyContent: 'center', width: 128 }}>
          <Fingerprint color={p.primary} size={64} strokeWidth={1.5} />
        </View>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Txt style={{ textAlign: 'center' }} variant="h1">
            Unlock with your fingerprint
          </Txt>
          <Txt style={{ textAlign: 'center' }} variant="muted">
            Optional. Your PIN always works too.
          </Txt>
        </View>
      </View>
      <Button
        onPress={async () => {
          const ok = await biometricUnlock('Turn on fingerprint unlock')
          set({ biometric: ok, biometricAsked: true })
        }}
        title="Turn on fingerprint"
      />
      <Button onPress={() => set({ biometric: false, biometricAsked: true })} title="Not now" variant="secondary" />
    </Screen>
  )
}

type WalletId = 'phantom' | 'solflare'
// Both use Mobile Wallet Adapter: Android opens the wallet (or asks which, if both are installed).
const WALLETS: { id: WalletId; name: string; Logo: (p: { size?: number }) => React.ReactNode }[] = [
  { id: 'phantom', name: 'Phantom', Logo: PhantomLogo },
  { id: 'solflare', name: 'Solflare', Logo: SolflareLogo },
]

export function ConnectStep() {
  const p = usePalette()
  const { set } = usePrefs()
  const { connect } = useMobileWallet()
  const [canBio, setCanBio] = useState(false)
  useEffect(() => {
    void biometricsAvailable().then(setCanBio)
  }, [])
  const [busy, setBusy] = useState<WalletId | null>(null)
  const [error, setError] = useState<string | null>(null)

  const open = async (id: WalletId) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    setBusy(id)
    setError(null)
    try {
      await connect()
    } catch (e) {
      setError(formatError(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Screen>
      <StepHeader
        // Back to the fingerprint step, or to the PIN if this phone has no fingerprint sensor.
        onBack={() => (canBio ? set({ biometricAsked: false }) : void clearPin().then(() => set({ pinDone: false, biometricAsked: false })))}
        step={5}
      />
      <View style={{ gap: 6 }}>
        <Txt variant="h1">Connect your wallet</Txt>
        <Txt variant="muted">Your wallet is your account. You approve every change to your vault in it.</Txt>
      </View>
      <View style={{ alignItems: 'center', paddingVertical: 24 }}>
        <View style={{ alignItems: 'center', backgroundColor: p.primarySoft, borderRadius: 64, height: 128, justifyContent: 'center', width: 128 }}>
          <Wallet color={p.primary} size={60} strokeWidth={1.5} />
        </View>
      </View>
      <View style={{ gap: 12 }}>
        {WALLETS.map((w) => (
          <Pressable
            accessibilityLabel={`Connect ${w.name}`}
            accessibilityRole="button"
            accessibilityState={{ busy: busy === w.id, disabled: !!busy }}
            disabled={!!busy}
            key={w.id}
            onPress={() => void open(w.id)}
            style={({ pressed }) => ({
              alignItems: 'center',
              backgroundColor: p.surface,
              borderColor: p.line,
              borderRadius: 20,
              borderWidth: 1,
              flexDirection: 'row',
              gap: 14,
              minHeight: 72,
              opacity: busy && busy !== w.id ? 0.5 : 1,
              paddingHorizontal: 16,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            })}
          >
            <w.Logo size={44} />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontFamily: fonts.bold, fontSize: 17 }}>{busy === w.id ? `Opening ${w.name}…` : w.name}</Txt>
              <Txt variant="small">Connect on Solana Devnet</Txt>
            </View>
            {busy === w.id ? <ActivityIndicator color={p.primary} /> : <ChevronRight color={p.textMuted} size={22} strokeWidth={2.25} />}
          </Pressable>
        ))}
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <View style={{ backgroundColor: p.surface2, borderRadius: 16, gap: 6, padding: 14 }}>
        <Txt style={{ fontFamily: fonts.semibold, fontSize: 13 }}>Before connecting on Android:</Txt>
        <Txt variant="small">1. Unlock Phantom or Solflare and turn on Devnet (Phantom: Settings → Developer Settings → Testnet Mode → Solana Devnet).</Txt>
        <Txt variant="small">2. If the wallet opens without a prompt, return here, enable Testnet Mode in the wallet first, and tap again.</Txt>
        <Pressable accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync('https://faucet.solana.com')}>
          <Txt style={{ color: p.primary, fontFamily: fonts.semibold, fontSize: 13 }}>Need Devnet SOL? Open faucet.solana.com →</Txt>
        </Pressable>
      </View>
    </Screen>
  )
}
