import { DEMO_POLICY } from '@speakpay/shared'
import { useEffect } from 'react'
import { Text, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import { LogoMark } from '@/components/brand'
import { GradientFill } from '@/components/visuals'
import { fonts } from '@/constants/theme'
import { formatSol } from '@/features/shared/describe-run'

const ease = Easing.inOut(Easing.sin)

function useFloat(amount: number, ms: number) {
  const v = useSharedValue(0)
  useEffect(() => {
    v.set(withRepeat(withSequence(withTiming(amount, { duration: ms / 2, easing: ease }), withTiming(0, { duration: ms / 2, easing: ease })), -1, false))
  }, [amount, ms, v])
  return v
}

function Coin({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', borderRadius: size / 2, elevation: 8, height: size, justifyContent: 'center', shadowColor: '#1B0B2E', shadowOffset: { height: 14, width: 0 }, shadowOpacity: 0.3, shadowRadius: 16, width: size }}>
      <Svg height={size} style={{ position: 'absolute' }} width={size}>
        <Defs>
          <RadialGradient cx="32%" cy="28%" id={`coin${size}`} r="80%">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="0.3" stopColor="#E6E6EE" />
            <Stop offset="0.7" stopColor="#A9A9B8" />
            <Stop offset="1" stopColor="#7C7C8C" />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} fill={`url(#coin${size})`} r={size / 2} />
        <Circle cx={size / 2} cy={size / 2} fill="none" r={size / 2 - 3} stroke="rgba(255,255,255,0.6)" strokeWidth={5} />
      </Svg>
      <View>{children}</View>
    </View>
  )
}

function CardFace({ label, value, colors, dark }: { label: string; value: string; colors: string[]; dark?: boolean }) {
  const c = dark ? '#0D2B2F' : '#FFFFFF'
  return (
    <View style={{ borderRadius: 20, height: 158, justifyContent: 'space-between', overflow: 'hidden', padding: 16, width: 250 }}>
      <GradientFill colors={colors} />
      <View>
        <LogoMark color={c} size={28} />
      </View>
      <View>
        <Text style={{ color: c, fontFamily: fonts.semibold, fontSize: 11, opacity: 0.8 }}>{label}</Text>
        <Text style={{ color: c, fontFamily: fonts.bold, fontSize: 22, letterSpacing: -0.4 }}>{value}</Text>
      </View>
    </View>
  )
}

/** Welcome illustration: two floating cards with the default spending limits, and two coins. */
export function WelcomeArt() {
  const a = useFloat(-6, 6000)
  const b = useFloat(6, 6000)
  const c1 = useFloat(-10, 5000)
  const c2 = useFloat(8, 5500)
  const back = useAnimatedStyle(() => ({ transform: [{ rotate: '-9deg' }, { translateY: a.value }] }))
  const front = useAnimatedStyle(() => ({ transform: [{ rotate: '-6deg' }, { translateY: b.value }] }))
  const coin1 = useAnimatedStyle(() => ({ transform: [{ translateY: c1.value }, { rotate: `${c1.value * 0.8}deg` }] }))
  const coin2 = useAnimatedStyle(() => ({ transform: [{ translateY: c2.value }, { rotate: `${c2.value * 1.2}deg` }] }))
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignSelf: 'center', height: 280, width: 330 }}>
      <Animated.View style={[{ elevation: 10, left: 6, position: 'absolute', shadowColor: '#2A8F9A', shadowOffset: { height: 18, width: 0 }, shadowOpacity: 0.32, shadowRadius: 22, top: 84 }, back]}>
        <CardFace colors={['#9FE3C9', '#5FC7C0', '#2A8F9A']} dark label="Per day" value={formatSol(DEMO_POLICY.dailyCapLamports)} />
      </Animated.View>
      <Animated.View style={[{ elevation: 14, position: 'absolute', right: 4, shadowColor: '#3D1766', shadowOffset: { height: 24, width: 0 }, shadowOpacity: 0.45, shadowRadius: 26, top: 30 }, front]}>
        <CardFace colors={['#7B3FC4', '#3D1766', '#1B0B2E']} label="Per payment" value={formatSol(DEMO_POLICY.maxPerTxLamports)} />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', right: 22, top: 176 }, coin1]}>
        <Coin size={86}>
          <LogoMark color="#7C7C8C" size={46} />
        </Coin>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', right: -6, top: -6 }, coin2]}>
        <Coin size={72}>
          <Text style={{ color: '#6A6A7A', fontFamily: fonts.bold, fontSize: 17 }}>SOL</Text>
        </Coin>
      </Animated.View>
    </View>
  )
}
