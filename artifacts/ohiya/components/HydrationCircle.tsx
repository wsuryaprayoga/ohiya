import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { palette } from '@/constants/colors';
import { fmtLiters } from '@/lib/hydration';
import { T } from './ui';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const SIZE = 256;
const R = 125.5;
const C = 2 * Math.PI * R;

export function HydrationCircle({ consumedMl, targetMl }: { consumedMl: number; targetMl: number }) {
  const ratio = targetMl > 0 ? consumedMl / targetMl : 0;
  const pct = Math.round(ratio * 100);
  const progress = useSharedValue(0);
  const pulse = useSharedValue(1);

  useEffect(() => {
    progress.value = withTiming(Math.min(1, ratio), { duration: 900, easing: Easing.out(Easing.cubic) });
    pulse.value = withSequence(withTiming(1.035, { duration: 180 }), withTiming(1, { duration: 320 }));
  }, [ratio, progress, pulse]);

  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - progress.value) }));
  const innerStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  return (
    <View style={styles.wrap} accessibilityLabel={`${pct} persen dari target harian`}>
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        <Circle cx={128} cy={128} r={R} stroke={palette.mist} strokeWidth={5} fill="none" />
        <AnimatedCircle
          cx={128}
          cy={128}
          r={R}
          stroke={palette.blueBright}
          strokeWidth={5}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${C} ${C}`}
          animatedProps={ringProps}
          transform="rotate(-90 128 128)"
        />
      </Svg>
      <Animated.View style={[styles.inner, innerStyle]}>
        <Svg width={232} height={232} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="g" x1="232" y1="0" x2="52.6" y2="201" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={palette.cyan} />
              <Stop offset="1" stopColor={palette.cobalt} />
            </LinearGradient>
          </Defs>
          <Circle cx={116} cy={116} r={116} fill="url(#g)" />
        </Svg>
        <T w="light" style={styles.small}>
          {fmtLiters(consumedMl)}
          <T w="light" style={styles.unit}>L</T>
        </T>
        <T style={styles.pct}>{pct}%</T>
        <T w="light" style={styles.small}>
          {fmtLiters(targetMl)}
          <T w="light" style={styles.unit}>L</T>
        </T>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  inner: { width: 232, height: 232, alignItems: 'center', justifyContent: 'center' },
  small: { color: palette.white, fontSize: 24 },
  unit: { color: palette.white, fontSize: 13 },
  pct: { color: palette.white, fontSize: 64, lineHeight: 78 },
});
