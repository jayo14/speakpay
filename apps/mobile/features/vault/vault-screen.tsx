import { explorerAddressUrl, explorerTxUrl, type VaultReadResponse } from '@speakpay/shared'
import * as WebBrowser from 'expo-web-browser'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import * as Haptics from 'expo-haptics'
import { ArrowDownToLine, ArrowUpFromLine, ChevronDown, FlaskConical, Lock } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'
import { IceCube, LogoMark } from '@/components/brand'
import { GradientFill } from '@/components/visuals'
import { TonePill } from '@/components/tone-icon'
import { Button, Card, ErrorText, Row, Txt } from '@/components/ui'
import { AppConfig } from '@/constants/app-config'
import { fonts, HOLO } from '@/constants/theme'
import { StepHeader } from '@/features/onboarding/onboarding-steps'
import { usePrefs } from '@/features/prefs/prefs-provider'
import { usePalette } from '@/features/prefs/prefs-provider'
import { formatSol } from '@/features/shared/describe-run'
import { ReadinessCard } from '@/features/vault/readiness-card'
import { RoguePanel } from '@/features/vault/rogue-panel'
import { FundPicker, PRESETS, RulesEditor, type Rules } from '@/features/vault/rules-editor'
import { useOwnerAction } from '@/features/vault/use-vault'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'

function ActionResult({ action }: { action: ReturnType<typeof useOwnerAction> }) {
  const p = usePalette()
  return (
    <>
      {action.isError ? <ErrorText>{formatError(action.error)}</ErrorText> : null}
      {action.data?.signature ? (
        <Pressable onPress={() => void WebBrowser.openBrowserAsync(explorerTxUrl(action.data.signature))}>
          <Txt style={{ color: p.primary, fontFamily: fonts.semibold }}>Confirmed on Solana · {ellipsify(action.data.signature, 6)}</Txt>
        </Pressable>
      ) : null}
    </>
  )
}

/** Setup step 5: spending rules. */
export function RulesStep() {
  const action = useOwnerAction()
  const { disconnect } = useMobileWallet()
  return (
    <>
      <StepHeader onBack={() => void disconnect()} step={5} />
      <View style={{ gap: 6 }}>
        <Txt variant="h1">Set your spending rules</Txt>
        <Txt variant="muted">Solana enforces these limits — not the AI. You can change them any time.</Txt>
      </View>
      <RulesEditor
        busy={action.isPending}
        initial={PRESETS[1]!.rules}
        initialTrusted={AppConfig.merchantCleanWallet}
        onSubmit={(r, allowlist) =>
          action.mutate({ action: 'init', params: { max_per_tx_lamports: r.maxPerTxLamports, daily_cap_lamports: r.dailyCapLamports, cooldown_secs: r.cooldownSecs, allowlist } })
        }
        submitLabel="Create my vault"
      />
      <ActionResult action={action} />
    </>
  )
}

/** Setup step 6: first deposit. Back goes to the rules (the vault exists, so that's an update). */
export function FundsStep({ data }: { data: VaultReadResponse }) {
  const action = useOwnerAction()
  const [editing, setEditing] = useState(false)
  const v = data.vault!
  const current: Rules = { maxPerTxLamports: v.max_per_tx_lamports, dailyCapLamports: v.daily_cap_lamports, cooldownSecs: v.cooldown_secs }
  if (editing)
    return (
      <>
        <StepHeader onBack={() => setEditing(false)} step={5} />
        <View style={{ gap: 6 }}>
          <Txt variant="h1">Change your spending rules</Txt>
          <Txt variant="muted">Your vault is already created. Pick new limits and approve the change in your wallet.</Txt>
        </View>
        <RulesEditor
          busy={action.isPending}
          initial={current}
          initialTrusted={v.allowlist[0] ?? ''}
          onSubmit={(r, allowlist) =>
            action.mutate(
              {
                action: 'update_policy',
                params: { max_per_tx_lamports: r.maxPerTxLamports, daily_cap_lamports: r.dailyCapLamports, cooldown_secs: r.cooldownSecs, allowlist, agent_delegate: v.agent_delegate },
              },
              { onSuccess: () => setEditing(false) },
            )
          }
          submitLabel="Save and continue"
        />
        <Button onPress={() => setEditing(false)} title="Keep my current rules" variant="secondary" />
        <ActionResult action={action} />
      </>
    )
  return (
    <>
      <StepHeader onBack={() => setEditing(true)} step={6} />
      <View style={{ gap: 6 }}>
        <Txt variant="h1">Add funds</Txt>
        <Txt variant="muted">Move Devnet SOL from your wallet into your vault. Your agent can only spend what&apos;s here.</Txt>
      </View>
      <FundPicker busy={action.isPending} label="Add" onFund={(lamports) => action.mutate({ action: 'deposit', params: { amount_lamports: lamports } })} />
      <ActionResult action={action} />
    </>
  )
}

function useNowSecs() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 15_000)
    return () => clearInterval(id)
  }, [])
  return now
}

function Disclosure({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  const p = usePalette()
  const [open, setOpen] = useState(false)
  return (
    <View style={{ gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)} style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
        {icon}
        <Txt style={{ fontFamily: fonts.semibold }}>{title}</Txt>
        <ChevronDown color={p.text} size={16} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>
      {open ? <Animated.View entering={FadeIn.duration(200)}>{children}</Animated.View> : null}
    </View>
  )
}

function KVRow({ k, v }: { k: string; v: string }) {
  return (
    <Row>
      <Txt variant="muted">{k}</Txt>
      <Txt style={{ fontFamily: fonts.bold }}>{v}</Txt>
    </Row>
  )
}

function Action({ label, icon, bg, onPress, on, disabled }: { label: string; icon: React.ReactNode; bg: string; onPress: () => void; on?: boolean; disabled?: boolean }) {
  const p = usePalette()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, expanded: on }}
      disabled={disabled}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
        onPress()
      }}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: on ? p.surface2 : p.surface,
        borderColor: p.line,
        borderRadius: 20,
        borderWidth: 1,
        flex: 1,
        gap: 8,
        opacity: disabled ? 0.5 : 1,
        paddingVertical: 16,
        transform: [{ scale: pressed ? 0.92 : 1 }],
      })}
    >
      <View style={{ alignItems: 'center', backgroundColor: bg, borderRadius: 24, height: 48, justifyContent: 'center', width: 48 }}>{icon}</View>
      <Txt style={{ fontFamily: fonts.bold, fontSize: 13 }}>{label}</Txt>
    </Pressable>
  )
}

// Vault: the holographic vault card, quick actions, rules and the Security test.
export function VaultScreen({ data, onChanged }: { data: VaultReadResponse; onChanged: () => void }) {
  const p = usePalette()
  const { prefs } = usePrefs()
  const action = useOwnerAction()
  const [panel, setPanel] = useState<'none' | 'fund' | 'withdraw'>('none')
  const [confirmWithdraw, setConfirmWithdraw] = useState(false)
  const now = useNowSecs()
  const v = data.vault!
  const current: Rules = { maxPerTxLamports: v.max_per_tx_lamports, dailyCapLamports: v.daily_cap_lamports, cooldownSecs: v.cooldown_secs }
  const spent = now - v.window_start_ts < 86_400 ? v.daily_spent_lamports : 0
  const toggle = (x: 'fund' | 'withdraw') => {
    setConfirmWithdraw(false)
    setPanel((cur) => (cur === x ? 'none' : x))
  }

  return (
    <>
      <View style={{ aspectRatio: 1.586, borderRadius: 24, elevation: 10, justifyContent: 'space-between', overflow: 'hidden', padding: 20, shadowColor: '#3D1766', shadowOffset: { height: 20, width: 0 }, shadowOpacity: 0.22, shadowRadius: 30 }}>
        <GradientFill colors={HOLO} />
        <Row>
          <LogoMark color="#3D1766" size={38} />
          <View style={{ backgroundColor: 'rgba(27,11,46,0.12)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 }}>
            <Txt style={{ color: '#1B0B2E', fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.7 }}>DEVNET</Txt>
          </View>
        </Row>
        <View>
          <Txt style={{ color: '#1B0B2E', fontFamily: fonts.bold, fontSize: 13, opacity: 0.7 }}>Vault balance</Txt>
          <Txt style={{ color: '#1B0B2E', fontSize: 34 }} variant="big">
            {formatSol(data.vault_funds_lamports)}
          </Txt>
        </View>
        <Row>
          <Txt style={{ color: '#1B0B2E', fontFamily: fonts.bold }}>{prefs.username ? `@${prefs.username}` : 'Your vault'}</Txt>
          <Pressable onPress={() => void WebBrowser.openBrowserAsync(explorerAddressUrl(v.vault_pda))}>
            <Txt style={{ color: '#1B0B2E', opacity: 0.75 }} variant="mono">
              {ellipsify(v.vault_pda, 4)}
            </Txt>
          </Pressable>
        </Row>
        {v.is_frozen ? (
          <Animated.View entering={FadeIn.duration(280)} style={{ alignItems: 'center', backgroundColor: 'rgba(227,246,253,0.86)', bottom: 0, gap: 6, justifyContent: 'center', left: 0, position: 'absolute', right: 0, top: 0 }}>
            <IceCube color="#0B4A66" size={56} />
            <Txt style={{ color: '#0B4A66', fontFamily: fonts.bold, fontSize: 18 }}>Frozen</Txt>
          </Animated.View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Action
          bg={p.frozenSoft}
          disabled={action.isPending}
          icon={v.is_frozen ? <Lock color={p.frozen} size={24} strokeWidth={2.25} /> : <IceCube color={p.frozen} size={26} />}
          label={action.isPending && action.variables?.action === 'toggle_freeze' ? 'Approve…' : v.is_frozen ? 'Unfreeze' : 'Freeze'}
          onPress={() => action.mutate({ action: 'toggle_freeze', params: { frozen: !v.is_frozen } }, { onSettled: onChanged })}
        />
        <Action bg={p.primarySoft} icon={<ArrowDownToLine color={p.primary} size={24} strokeWidth={2.25} />} label="Add funds" on={panel === 'fund'} onPress={() => toggle('fund')} />
        <Action bg={p.blockedSoft} icon={<ArrowUpFromLine color={p.blocked} size={24} strokeWidth={2.25} />} label="Withdraw" on={panel === 'withdraw'} onPress={() => toggle('withdraw')} />
      </View>

      {panel === 'fund' ? (
        <Animated.View entering={FadeIn.duration(220)}>
          <Card>
            <Txt variant="h2">Add funds</Txt>
            <FundPicker
              busy={action.isPending && action.variables?.action === 'deposit'}
              label="Add"
              onFund={(lamports) => action.mutate({ action: 'deposit', params: { amount_lamports: lamports } }, { onSettled: onChanged })}
            />
          </Card>
        </Animated.View>
      ) : null}
      {panel === 'withdraw' ? (
        <Animated.View entering={FadeIn.duration(220)}>
          <Card>
            <Txt variant="h2">Withdraw</Txt>
            <Txt variant="muted">Move everything in the vault back to your wallet. Works even while frozen.</Txt>
            <Button
              busy={action.isPending && action.variables?.action === 'withdraw_all'}
              disabled={data.vault_funds_lamports === 0}
              icon={<ArrowUpFromLine color={p.blocked} size={18} strokeWidth={2} />}
              onPress={() => {
                if (!confirmWithdraw) return setConfirmWithdraw(true)
                setConfirmWithdraw(false)
                action.mutate({ action: 'withdraw_all' }, { onSettled: onChanged })
              }}
              title={confirmWithdraw ? `Tap again to withdraw ${formatSol(data.vault_funds_lamports)}` : 'Withdraw all'}
              variant="danger"
            />
          </Card>
        </Animated.View>
      ) : null}

      <ActionResult action={action} />

      <Card>
        <Row>
          <Txt variant="label">Spent today</Txt>
          <Txt variant="label">
            {formatSol(spent)} of {formatSol(v.daily_cap_lamports)} · {v.tx_count} payment{v.tx_count === 1 ? '' : 's'}
          </Txt>
        </Row>
        <View style={{ backgroundColor: p.surface3, borderRadius: 3, height: 6, overflow: 'hidden' }}>
          <View style={{ backgroundColor: p.primary, borderRadius: 3, height: 6, width: `${Math.min(100, (spent / v.daily_cap_lamports) * 100)}%` }} />
        </View>
      </Card>

      <Card>
        <Row>
          <Txt variant="h2">Your rules</Txt>
          <TonePill label={v.is_frozen ? 'Frozen' : 'Active'} tone={v.is_frozen ? 'frozen' : 'paid'} />
        </Row>
        <KVRow k="Per payment" v={`up to ${formatSol(v.max_per_tx_lamports)}`} />
        <KVRow k="Per day" v={`up to ${formatSol(v.daily_cap_lamports)}`} />
        <KVRow k="Wait between payments" v={`${v.cooldown_secs}s`} />
        <KVRow k="Who it can pay" v={v.allowlist.length ? (v.allowlist.length === 1 ? '1 trusted wallet' : `${v.allowlist.length} trusted wallets`) : 'Anyone'} />
        <Disclosure title="Edit rules">
          <RulesEditor
            busy={action.isPending && action.variables?.action === 'update_policy'}
            initial={current}
            initialTrusted={v.allowlist[0] ?? ''}
            onSubmit={(r, allowlist) =>
              action.mutate(
                {
                  action: 'update_policy',
                  params: { max_per_tx_lamports: r.maxPerTxLamports, daily_cap_lamports: r.dailyCapLamports, cooldown_secs: r.cooldownSecs, allowlist, agent_delegate: v.agent_delegate },
                },
                { onSettled: onChanged },
              )
            }
            submitLabel="Save rules"
          />
        </Disclosure>
      </Card>

      <Card>
        <Disclosure icon={<FlaskConical color={p.text} size={18} strokeWidth={2} />} title="Security test & demo checks">
          <View style={{ gap: 20 }}>
            <Txt variant="small">Try a rogue payment and watch the vault stop it.</Txt>
            <ReadinessCard data={data} />
            <RoguePanel onRun={onChanged} vaultPda={v.vault_pda} />
            <View style={{ gap: 6 }}>
              {[
                ['Vault', v.vault_pda],
                ['Funds', v.vault_funds_pda],
                ['Agent key', v.agent_delegate],
              ].map(([k, addr]) => (
                <Pressable key={k} onPress={() => void WebBrowser.openBrowserAsync(explorerAddressUrl(addr!))} style={{ flexDirection: 'row', gap: 12 }}>
                  <Txt style={{ width: 90 }} variant="muted">
                    {k}
                  </Txt>
                  <Txt style={{ color: p.primary }}>{ellipsify(addr!, 6)}</Txt>
                </Pressable>
              ))}
            </View>
          </View>
        </Disclosure>
      </Card>
    </>
  )
}
