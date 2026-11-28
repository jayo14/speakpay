import { LANGUAGES, languageInfo, translate, type LanguageCode, type LanguageInfo, type MessageKey } from '@speakpay/shared'
import * as Haptics from 'expo-haptics'
import { Check, ChevronDown } from 'lucide-react-native'
import { useCallback, useId, useState } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { ClipPath, Defs, Path, Rect } from 'react-native-svg'
import { Sheet } from '@/components/sheet'
import { Txt } from '@/components/ui'
import { fonts, radius } from '@/constants/theme'
import { usePalette, usePrefs } from '@/features/prefs/prefs-provider'

// App language: translated main screens (packages/shared i18n), ElevenLabs listens in it, and replies are
// spoken in it where the voice supports it. Same options and strings as the web app.
type FlagId = LanguageInfo['flag']

const STRIPES: Record<Exclude<FlagId, 'gb'>, { dir: 'v' | 'h'; colors: string[]; weights: number[] }> = {
  ng: { dir: 'v', colors: ['#008751', '#FFFFFF', '#008751'], weights: [1, 1, 1] },
  fr: { dir: 'v', colors: ['#002654', '#FFFFFF', '#CE1126'], weights: [1, 1, 1] },
  es: { dir: 'h', colors: ['#AA151B', '#F1BF00', '#AA151B'], weights: [1, 2, 1] },
}

/** Small vector flags, same as the web app. Yorùbá and Igbo use Nigeria's flag. */
export function Flag({ id, size = 30 }: { id: FlagId; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const h = Math.round((size * 2) / 3)
  const frame = { borderColor: 'rgba(0,0,0,0.12)', borderRadius: 5, borderWidth: 1, height: h, overflow: 'hidden' as const, width: size }
  if (id === 'gb') {
    return (
      <View style={frame}>
        <Svg height="100%" preserveAspectRatio="xMidYMid slice" viewBox="0 0 60 30" width="100%">
          <Defs>
            <ClipPath id={`t${uid}`}>
              <Path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
            </ClipPath>
          </Defs>
          <Rect fill="#012169" height="30" width="60" />
          <Path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
          <Path clipPath={`url(#t${uid})`} d="M0,0 L60,30 M60,0 L0,30" stroke="#C8102E" strokeWidth="4" />
          <Path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
          <Path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
        </Svg>
      </View>
    )
  }
  const f = STRIPES[id]
  const total = f.weights.reduce((a, b) => a + b, 0)
  const span = f.dir === 'v' ? 120 : 80
  const starts = f.weights.map((_, i) => (span * f.weights.slice(0, i).reduce((a, b) => a + b, 0)) / total)
  return (
    <View style={frame}>
      <Svg height="100%" preserveAspectRatio="none" viewBox="0 0 120 80" width="100%">
        {f.colors.map((c, i) => {
          const len = (span * f.weights[i]!) / total
          return f.dir === 'v' ? <Rect fill={c} height="80" key={i} width={len} x={starts[i]} /> : <Rect fill={c} height={len} key={i} width="120" y={starts[i]} />
        })}
      </Svg>
    </View>
  )
}

/** The app language (from prefs) and a translator for it. */
export function useT() {
  const { prefs } = usePrefs()
  const info = languageInfo(prefs.language)
  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(info.code, key, vars), [info.code])
  return { lang: info.code, info, t }
}

/**
 * Language dropdown: a field showing the current language; tapping it opens a list of all five
 * (Android's equivalent of a dropdown). Screen readers hear "Language: English, button".
 */
export function LanguageSelect({ value, onChange, label }: { value: string; onChange: (code: LanguageCode) => void; label: string }) {
  const p = usePalette()
  const [open, setOpen] = useState(false)
  const current = languageInfo(value)
  return (
    <>
      <Pressable
        accessibilityHint="Opens the list of languages"
        accessibilityLabel={`${label}: ${current.native}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          alignItems: 'center',
          backgroundColor: p.surface2,
          borderColor: p.line,
          borderRadius: radius.field,
          borderWidth: 1,
          flexDirection: 'row',
          gap: 12,
          minHeight: 56,
          paddingHorizontal: 16,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        })}
      >
        <Flag id={current.flag} />
        <Txt style={{ flex: 1, fontFamily: fonts.bold, fontSize: 16 }}>
          {current.native}
          {current.native !== current.name ? <Txt variant="muted"> · {current.name}</Txt> : null}
        </Txt>
        <ChevronDown color={p.textMuted} size={20} strokeWidth={2.25} />
      </Pressable>
      <Sheet onClose={() => setOpen(false)} open={open}>
        <Txt variant="label">{label}</Txt>
        <View accessibilityRole="radiogroup" style={{ gap: 4 }}>
          {LANGUAGES.map((l) => {
            const on = l.code === current.code
            return (
              <Pressable
                accessibilityLabel={`${l.native}, ${l.name}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                key={l.code}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined)
                  onChange(l.code)
                  setOpen(false)
                }}
                style={({ pressed }) => ({ alignItems: 'center', backgroundColor: on || pressed ? p.surface2 : 'transparent', borderRadius: 14, flexDirection: 'row', gap: 14, minHeight: 52, paddingHorizontal: 12 })}
              >
                <Flag id={l.flag} />
                <Txt style={{ color: on ? p.primary : p.text, flex: 1, fontFamily: fonts.bold, fontSize: 16 }}>
                  {l.native}
                  {l.native !== l.name ? <Txt variant="muted"> · {l.name}</Txt> : null}
                </Txt>
                {on ? <Check color={p.primary} size={20} strokeWidth={2.5} /> : null}
              </Pressable>
            )
          })}
        </View>
      </Sheet>
    </>
  )
}

/** What changes with the language, in that language. */
export function LanguageNote({ value }: { value: string }) {
  const info = languageInfo(value)
  if (info.code === 'en') return null
  return (
    <Txt variant="small">
      {translate(info.code, 'lang.partial')}
      {info.spoken ? '' : ` ${translate(info.code, 'lang.spokenEnglish')}`}
    </Txt>
  )
}
