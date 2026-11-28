import { useEffect, useId } from 'react'
import { StyleProp, View, ViewStyle } from 'react-native'
import Animated, { Easing, SharedValue, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated'
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'

const svgId = (raw: string) => raw.replace(/[^a-zA-Z0-9_-]/g, '')

/** A linear gradient that fills its parent (put it first inside a View with overflow hidden). */
export function GradientFill({ colors, style, vertical }: { colors: readonly string[]; style?: StyleProp<ViewStyle>; vertical?: boolean }) {
  const id = svgId(`g${useId()}`)
  return (
    <View pointerEvents="none" style={[{ bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 }, style]}>
      <Svg height="100%" width="100%">
        <Defs>
          <LinearGradient id={id} x1="0" x2={vertical ? '0' : '1'} y1="0" y2="1">
            {colors.map((c, i) => (
              <Stop key={`${c}${i}`} offset={i / (colors.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect fill={`url(#${id})`} height="100%" width="100%" />
      </Svg>
    </View>
  )
}

/** A soft radial glow: `color` in the middle fading to transparent. */
export function Glow({ size, color, opacity = 1 }: { size: number; color: string; opacity?: number }) {
  const id = svgId(`r${useId()}`)
  return (
    <Svg height={size} width={size}>
      <Defs>
        <RadialGradient cx="50%" cy="50%" id={id} r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={opacity} />
          <Stop offset="0.45" stopColor={color} stopOpacity={opacity * 0.55} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} fill={`url(#${id})`} r={size / 2} />
    </Svg>
  )
}

const ease = Easing.inOut(Easing.sin)

/** One drifting light inside the sphere. `path` is a loop of [x, y, scale] points. */
function Blob({ size, color, at, path, f, slow, fast, live }: { size: number; color: string; at: [number, number]; path: [number, number, number][]; f: number; slow: number; fast: number; live: boolean }) {
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const k = useSharedValue(1)
  useEffect(() => {
    const step = (live ? fast : slow) / path.length
    x.set(withRepeat(withSequence(...path.map(([px]) => withTiming(px * f, { duration: step, easing: ease }))), -1, false))
    y.set(withRepeat(withSequence(...path.map(([, py]) => withTiming(py * f, { duration: step, easing: ease }))), -1, false))
    k.set(withRepeat(withSequence(...path.map(([, , pk]) => withTiming(pk, { duration: step, easing: ease }))), -1, false))
  }, [live, fast, slow, path, f, x, y, k])
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: k.value }] }))
  return (
    <Animated.View pointerEvents="none" style={[{ left: at[0], position: 'absolute', top: at[1] }, style]}>
      <Glow color={color} size={size} />
    </Animated.View>
  )
}

const PATH_A: [number, number, number][] = [[55, 25, 1.15], [10, 70, 0.9], [0, 0, 1]]
const PATH_B: [number, number, number][] = [[-80, -60, 1.2], [0, 0, 1]]
const PATH_C: [number, number, number][] = [[-40, -50, 1], [40, -10, 1.3], [0, 0, 1]]
const PATH_D: [number, number, number][] = [[50, -30, 1.1], [20, 30, 0.9], [0, 0, 1]]

/**
 * The Speak sphere: the vault card's lavender, mint, ice and blush lights drifting inside a glass ball.
 * They speed up while you talk; `level` (0..1, live mic volume) makes it swell.
 */
export function Sphere({ size, live, done, level }: { size: number; live: boolean; done: boolean; level: SharedValue<number> }) {
  const id = svgId(`s${useId()}`)
  const f = size / 220
  const body = useAnimatedStyle(() => ({ transform: [{ scale: done ? 0.94 : 1 + level.value * 0.07 }] }))
  return (
    <Animated.View
      style={[
        {
          borderColor: 'rgba(255,255,255,0.55)',
          borderRadius: size / 2,
          borderWidth: 1.5,
          elevation: 12,
          height: size,
          opacity: done ? 0.75 : 1,
          overflow: 'hidden',
          shadowColor: '#3D1766',
          shadowOffset: { height: 20, width: 0 },
          shadowOpacity: 0.3,
          shadowRadius: 30,
          width: size,
        },
        body,
      ]}
    >
      <Svg height={size} style={{ position: 'absolute' }} width={size}>
        <Defs>
          <RadialGradient cx="50%" cy="45%" id={id} r="60%">
            <Stop offset="0" stopColor="#C9B6F2" />
            <Stop offset="0.48" stopColor="#8C6CD6" />
            <Stop offset="1" stopColor="#3D1766" />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} fill={`url(#${id})`} r={size / 2} />
      </Svg>
      <Blob at={[14 * f, 10 * f]} color="#FFFFFF" fast={2600} live={live} f={f} path={PATH_A} size={150 * f} slow={7000} />
      <Blob at={[84 * f, 74 * f]} color="#9FE3C9" fast={3200} live={live} f={f} path={PATH_B} size={160 * f} slow={9000} />
      <Blob at={[70 * f, 96 * f]} color="#8FDCF7" fast={3800} live={live} f={f} path={PATH_C} size={120 * f} slow={11000} />
      <Blob at={[-10 * f, 110 * f]} color="#F3C9EC" fast={4400} live={live} f={f} path={PATH_D} size={100 * f} slow={13000} />
    </Animated.View>
  )
}
