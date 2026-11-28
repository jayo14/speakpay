import { getStrings, type AuditRunRow } from '@speakpay/shared'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated'
import { LogoTile } from '@/components/brand'
import { ToneIcon } from '@/components/tone-icon'
import { Card, ErrorText, Row, Txt } from '@/components/ui'
import { fonts } from '@/constants/theme'
import { receiptFromRow, type Receipt } from '@/features/activity/receipt'
import { ReceiptSheet } from '@/features/activity/receipt-sheet'
import { usePalette, usePrefs } from '@/features/prefs/prefs-provider'
import { describeRun, formatSol, type Tone } from '@/features/shared/describe-run'

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  const days = (today.getTime() - d.getTime()) / 86_400_000
  return days < 7 ? d.toLocaleDateString([], { weekday: 'long' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
}

/** One plain-language row; shared by Activity and Recent on Speak. */
export function ActivityRow({ row, onOpen }: { row: AuditRunRow; onOpen: () => void }) {
  const p = usePalette()
  const d = describeRun(row)
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => ({ alignItems: 'center', backgroundColor: pressed ? p.surface2 : 'transparent', borderRadius: 14, flexDirection: 'row', gap: 12, padding: 10 })}
    >
      <ToneIcon tone={d.tone} />
      <View style={{ flex: 1 }}>
        <Txt numberOfLines={1} style={{ fontFamily: fonts.bold }}>
          {d.title}
        </Txt>
        <Txt numberOfLines={2} variant="small">
          {d.detail} · {timeLabel(row.created_at)}
        </Txt>
      </View>
      {row.amount_lamports !== null ? (
        <Txt style={{ color: d.tone === 'paid' ? p.text : p.textMuted, fontFamily: fonts.bold }}>
          {d.tone === 'paid' ? `−${formatSol(row.amount_lamports)}` : formatSol(row.amount_lamports)}
        </Txt>
      ) : null}
    </Pressable>
  )
}

type Filter = 'all' | Exclude<Tone, 'neutral'>
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'paid', label: 'Paid' },
  { id: 'blocked', label: 'Stopped' },
  { id: 'frozen', label: 'Frozen' },
]

// Activity: every payment, block and freeze in plain language, grouped by day. Tap a row for its receipt.
export function ActivityScreen({ rows, error, live }: { rows: AuditRunRow[]; error: string | null; live: boolean }) {
  const p = usePalette()
  const { prefs } = usePrefs()
  const t = getStrings(prefs.language).activity
  const [open, setOpen] = useState<Receipt | null>(null)
  const [filter, setFilter] = useState<Filter>('all')

  const shown = rows.filter((r) => filter === 'all' || describeRun(r).tone === filter)
  const groups: { day: string; rows: AuditRunRow[] }[] = []
  for (const r of shown) {
    const day = dayLabel(r.created_at)
    const last = groups[groups.length - 1]
    if (last?.day === day) last.rows.push(r)
    else groups.push({ day, rows: [r] })
  }

  return (
    <>
      <Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FILTERS.map((f) => {
            const on = filter === f.id
            const label = f.id === 'all' ? t.all : f.id === 'paid' ? t.paid : f.id === 'blocked' ? t.stopped : t.frozen
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                key={f.id}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined)
                  setFilter(f.id)
                }}
                style={({ pressed }) => ({ backgroundColor: on ? p.text : p.surface, borderRadius: 19, paddingHorizontal: 15, paddingVertical: 9, transform: [{ scale: pressed ? 0.94 : 1 }] })}
              >
                <Txt style={{ color: on ? p.bg : p.textMuted, fontFamily: fonts.semibold, fontSize: 14 }}>{label}</Txt>
              </Pressable>
            )
          })}
        </View>
        <Txt style={{ color: live ? p.paid : p.textMuted, fontFamily: fonts.semibold }} variant="small">
          {live ? `● ${t.live}` : '○'}
        </Txt>
      </Row>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {shown.length === 0 && !error ? (
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 36 }}>
          <LogoTile size={64} />
          <Txt style={{ fontFamily: fonts.bold }}>{rows.length ? 'Nothing matches' : 'No activity yet'}</Txt>
          <Txt style={{ textAlign: 'center' }} variant="small">
            {rows.length ? 'Try another filter.' : 'Tap or hold the mic on Speak and say what to pay for.'}
          </Txt>
        </Card>
      ) : null}
      {groups.length ? (
        <Card style={{ gap: 0, paddingHorizontal: 8, paddingVertical: 4 }}>
          {groups.map((g) => (
            <View key={g.day}>
              <Txt style={{ fontFamily: fonts.bold, paddingBottom: 2, paddingHorizontal: 10, paddingTop: 12 }} variant="small">
                {g.day}
              </Txt>
              {g.rows.map((r, i) => (
                <Animated.View entering={FadeInDown.delay(Math.min(i, 8) * 30).duration(220)} key={r.id} layout={LinearTransition}>
                  <ActivityRow onOpen={() => setOpen(receiptFromRow(r))} row={r} />
                </Animated.View>
              ))}
            </View>
          ))}
        </Card>
      ) : null}
      <Txt variant="small">Voice transcripts are stored publicly for this Devnet demo.</Txt>
      <ReceiptSheet onClose={() => setOpen(null)} receipt={open} />
    </>
  )
}
