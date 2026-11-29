import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { palette } from '@/constants/colors';
import { Press, T } from '@/components/ui';
import { useAppIdentity } from '@/context/AppIdentityContext';

import { ONBOARDED_KEY } from '@/lib/hydration';
const native = Platform.OS !== 'web';

function Ripple({ delay }: { delay: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(a, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver: native }),
        Animated.timing(a, { toValue: 0, duration: 0, useNativeDriver: native }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a, delay]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ripple,
        { opacity: a.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.5, 0] }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.4, 2.2] }) }] },
      ]}
    />
  );
}

export default function Opening() {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAppIdentity();
  const insets = useSafeAreaInsets();
  const logo = useRef(new Animated.Value(0)).current;
  const cta = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(logo, { toValue: 1, duration: 900, easing: Easing.out(Easing.back(1.4)), useNativeDriver: native }),
      Animated.timing(cta, { toValue: 1, duration: 500, useNativeDriver: native }),
    ]).start();
  }, [logo, cta]);

  const go = async () => {
    if (isSignedIn) return router.replace('/home');
    let seen = false;
    try {
      seen = (await AsyncStorage.getItem(ONBOARDED_KEY)) === '1';
    } catch {
      seen = false;
    }
    router.replace(seen ? '/login' : '/onboarding');
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Image source={require('@/assets/photos/opening-imgChatGptImageNov212026034928Pm1.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={styles.center}>
        <Ripple delay={0} />
        <Ripple delay={1300} />
        <Animated.View style={{ opacity: logo, transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
          <Image source={require('@/assets/photos/logo-white.png')} style={{ width: 191, height: 76 }} contentFit="contain" accessibilityLabel="Ohiya!" />
        </Animated.View>
      </View>
      <Animated.View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 0) + 28, opacity: cta }]}>
        <Press testID="opening-continue" onPress={go} disabled={!isLoaded} haptics="medium" style={styles.btn}>
          <T style={{ color: palette.blue, fontSize: 18 }}>{isLoaded ? (isSignedIn ? 'Masuk ke Ohiya!' : 'Mulai') : 'Menyiapkan...'}</T>
        </Press>
        <T w="light" style={{ color: palette.white, fontSize: 13, textAlign: 'center', marginTop: 12 }}>Kebiasaan kecil, tubuh lebih sehat.</T>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.blue },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ripple: { position: 'absolute', width: 220, height: 220, borderRadius: 110, borderWidth: 2, borderColor: palette.white },
  bottom: { paddingHorizontal: 56 },
  btn: { backgroundColor: palette.white, height: 52, borderRadius: 50, alignItems: 'center', justifyContent: 'center' },
});
