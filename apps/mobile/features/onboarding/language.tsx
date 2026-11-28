import { ChevronDown } from 'lucide-react-native'
import { useId, useState } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { ClipPath, Defs, Path, Rect } from 'react-native-svg'
import { Txt } from '@/components/ui'
import { fonts, radius } from '@/constants/theme'
import { usePalette } from '@/features/prefs/prefs-provider'

// Language preference for accessibility: passed to ElevenLabs STT/TTS and response localization.
export const LANGUAGES = [
  { id: 'en', name: 'English', native: 'Default', flag: 'gb', ready: true },
  { id: 'yo', name: 'Yorùbá', native: 'Èdè Yorùbá', flag: 'ng', ready: true },
  { id: 'ig', name: 'Igbo', native: 'Asụsụ Igbo', flag: 'ng', ready: true },
  { id: 'es', name: 'Spanish', native: 'Español', flag: 'es', ready: true },
  { id: 'fr', name: 'French', native: 'Français', flag: 'fr', ready: true },
] as const

type FlagId = (typeof LANGUAGES)[number]['flag']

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

export function LanguageChoices({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const p = usePalette()
  const [open, setOpen] = useState(false)
  const current = LANGUAGES.find((l) => l.id === value) ?? LANGUAGES[0]

  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityLabel="Language"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={{
          alignItems: 'center',
          backgroundColor: p.surface2,
          borderColor: p.line,
          borderRadius: radius.field,
          borderWidth: 1,
          flexDirection: 'row',
          justifyContent: 'space-between',
          minHeight: 52,
          paddingHorizontal: 14,
        }}
      >
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <Flag id={current.flag} size={26} />
          <Txt style={{ fontFamily: fonts.semibold, fontSize: 15 }}>
            {current.name} ({current.native})
          </Txt>
        </View>
        <ChevronDown color={p.textMuted} size={18} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>

      {open ? (
        <View style={{ backgroundColor: p.surface, borderColor: p.line, borderRadius: radius.field, borderWidth: 1, overflow: 'hidden' }}>
          {LANGUAGES.map((l) => {
            const on = current.id === l.id
            return (
              <Pressable
                accessibilityRole="menuitem"
                key={l.id}
                onPress={() => {
                  onChange(l.id)
                  setOpen(false)
                }}
                style={{
                  alignItems: 'center',
                  backgroundColor: on ? p.primarySoft : p.surface,
                  flexDirection: 'row',
                  gap: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                }}
              >
                <Flag id={l.flag} size={24} />
                <Txt style={{ color: on ? p.primary : p.text, fontFamily: on ? fonts.bold : fonts.regular, fontSize: 15 }}>
                  {l.name} ({l.native})
                </Txt>
              </Pressable>
            )
          })}
        </View>
      ) : null}
    </View>
  )
}

export function LanguageNote({ value }: { value: string }) {
  const l = LANGUAGES.find((x) => x.id === value)
  if (!l || l.id === 'en') return null
  return <Txt variant="small">SpeakPay will listen and reply with spoken {l.name} accessibility support.</Txt>
}
