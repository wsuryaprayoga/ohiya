import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, interpolateColor, useAnimatedProps, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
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

  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: C * (1 - progress.value),
    stroke: interpolateColor(
      progress.value,
      [0, 0.5, 1],
      [palette.hydrationLowEnd, palette.hydrationMidEnd, palette.hydrationGoodEnd],
    ),
  }));
  const innerStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const lowGradientStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.5], [1, 0], 'clamp'),
  }));
  const midGradientStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.5, 1], [0, 1, 0], 'clamp'),
  }));
  const goodGradientStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.5, 1], [0, 1], 'clamp'),
  }));

  return (
    <View style={styles.wrap} accessibilityLabel={`${pct} persen dari target minuman pilihanmu; bukan pengukuran status hidrasi`}>
      <Svg width={SIZE} height={SIZE} pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ringLayer]}>
        <Circle cx={128} cy={128} r={R} stroke={palette.hydrationTrack} strokeWidth={5} fill="none" />
        <AnimatedCircle
          cx={128}
          cy={128}
          r={R}
          stroke={palette.hydrationLowEnd}
          strokeWidth={5}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${C} ${C}`}
          animatedProps={ringProps}
          transform="rotate(-90 128 128)"
        />
      </Svg>
      <Animated.View style={[styles.inner, innerStyle]}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, lowGradientStyle]}>
          <LinearGradient colors={[palette.hydrationLowStart, palette.hydrationLowEnd]} start={{ x: 1, y: 0 }} end={{ x: 0.23, y: 0.87 }} style={styles.gradient} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, midGradientStyle]}>
          <LinearGradient colors={[palette.hydrationMidStart, palette.hydrationMidEnd]} start={{ x: 1, y: 0 }} end={{ x: 0.23, y: 0.87 }} style={styles.gradient} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, goodGradientStyle]}>
          <LinearGradient colors={[palette.hydrationGoodStart, palette.hydrationGoodEnd]} start={{ x: 1, y: 0 }} end={{ x: 0.23, y: 0.87 }} style={styles.gradient} />
        </Animated.View>
        <T w="light" style={styles.small}>
          {fmtLiters(consumedMl)}
          <T w="light" style={styles.unit}>L</T>
        </T>
        <T style={styles.pct}>{pct}%</T>
        <T w="light" style={styles.small}>
          {fmtLiters(targetMl)}
          <T w="light" style={styles.unit}>L</T>
        </T>
        <T style={styles.caption}>target minuman</T>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  ringLayer: { zIndex: 0 },
  inner: { width: 232, height: 232, alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 1 },
  gradient: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 116, zIndex: 0 },
  small: { color: palette.hydrationText, fontSize: 24, position: 'relative', zIndex: 1 },
  unit: { color: palette.hydrationText, fontSize: 13 },
  pct: { color: palette.hydrationText, fontSize: 64, lineHeight: 78, position: 'relative', zIndex: 1 },
  caption: { color: palette.hydrationText, fontSize: 11, position: 'relative', zIndex: 1, marginTop: 4 },
});
