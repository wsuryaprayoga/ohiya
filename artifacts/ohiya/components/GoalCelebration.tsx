import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Modal, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';

const COLORS = ['#1b8acf', '#ffd02f', '#ef5e63', '#37c980', '#a56cf0', '#ff8a3d'];
const COUNT = 24;

function Confetti() {
  const { height } = useWindowDimensions();
  const pieces = useMemo(() => Array.from({ length: COUNT }, (_, index) => ({
    index,
    progress: new Animated.Value(0),
  })), []);

  useEffect(() => {
    const animations = pieces.map(({ index, progress }) => {
      const animation = Animated.loop(Animated.sequence([
        Animated.delay((index % 8) * 110),
        Animated.timing(progress, {
          toValue: 1,
          duration: 1900 + (index % 5) * 130,
          easing: Easing.linear,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(progress, { toValue: 0, duration: 0, useNativeDriver: Platform.OS !== 'web' }),
      ]));
      animation.start();
      return animation;
    });
    return () => animations.forEach((animation) => animation.stop());
  }, [pieces]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map(({ index, progress }) => {
        const left = `${((index * 43 + 9) % 97)}%` as `${number}%`;
        const fall = progress.interpolate({ inputRange: [0, 1], outputRange: [-45, height + 80] });
        const spin = progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${360 + index * 19}deg`] });
        const opacity = progress.interpolate({ inputRange: [0, 0.08, 0.85, 1], outputRange: [0, 1, 1, 0] });
        return (
          <Animated.View
            key={index}
            style={[
              styles.confetti,
              {
                left,
                top: -35 - (index % 4) * 20,
                width: index % 4 === 0 ? 10 : 7,
                height: index % 4 === 0 ? 14 : 9,
                backgroundColor: COLORS[index % COLORS.length],
                opacity,
                transform: [{ translateY: fall }, { rotate: spin }],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

export function GoalCelebration({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const scale = useRef(new Animated.Value(0.62)).current;
  useEffect(() => {
    if (!visible) return;
    scale.setValue(0.62);
    Animated.spring(scale, { toValue: 1, useNativeDriver: Platform.OS !== 'web', speed: 12, bounciness: 12 }).start();
    const timer = setTimeout(onClose, 4000);
    return () => clearTimeout(timer);
  }, [onClose, scale, visible]);

  const imageWidth = Math.min(width - 32, (height - 48) * 1.5, 620);
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop} testID="goal-celebration">
        <Confetti />
        <Animated.View style={{ width: imageWidth, height: imageWidth * 2 / 3, transform: [{ scale }] }}>
          <Image
            source={require('@/assets/photos/goal-achieved.png')}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            accessibilityLabel="Target minum harian tercapai"
            accessible
          />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2,35,81,0.58)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  confetti: { position: 'absolute', borderRadius: 2 },
});
