import { Pressable, View } from 'react-native'
import { Txt } from '@/components/ui'
import { fonts } from '@/constants/theme'
import { usePalette } from '@/features/prefs/prefs-provider'

// Language preference. UI only for now: the choice is saved, but SpeakPay still speaks and listens in
// English until Yorùbá support ships (docs/IDEAS.md). Same options as the web app.
export const LANGUAGES = [
  { id: 'en', name: 'English', native: 'Default', ready: true },
  { id: 'yo', name: 'Yorùbá', native: 'Èdè Yorùbá', ready: false },
] as const

export function LanguageChoices({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const p = usePalette()
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
      {LANGUAGES.map((l) => {
        const on = value === l.id
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            key={l.id}
            onPress={() => onChange(l.id)}
            style={({ pressed }) => ({
              alignItems: 'center',
              backgroundColor: on ? p.primarySoft : p.surface,
              borderColor: on ? p.primary : p.line,
              borderRadius: 18,
              borderWidth: 1.5,
              flexDirection: 'row',
              justifyContent: 'space-between',
              padding: 16,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            })}
          >
            <View>
              <Txt style={{ fontFamily: fonts.bold, fontSize: 16 }}>{l.name}</Txt>
              <Txt variant="small">{l.native}</Txt>
            </View>
            {l.ready ? null : (
              <View style={{ backgroundColor: p.surface2, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
                <Txt style={{ fontFamily: fonts.bold, fontSize: 13 }} variant="small">
                  Coming soon
                </Txt>
              </View>
            )}
          </Pressable>
        )
      })}
    </View>
  )
}

export function LanguageNote({ value }: { value: string }) {
  if (value !== 'yo') return null
  return <Txt variant="small">Saved. SpeakPay will switch to Yorùbá when it&apos;s ready; until then it speaks and listens in English.</Txt>
}
