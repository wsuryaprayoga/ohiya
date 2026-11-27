import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@clerk/expo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { palette } from '@/constants/colors';
import { Press, T } from '@/components/ui';
import { ONBOARDED_KEY } from '@/lib/hydration';

const SLIDES = [
  {
    img: require('@/assets/photos/onboarding-1-imgChatGptImageNov212026011211Pm1.jpg'),
    title: 'Catat Asupan Hidrasi Harianmu.',
    body: 'Mulai dari kebiasaan mencatat kebutuhan hidrasi tubuh.',
  },
  {
    img: require('@/assets/photos/onboarding-2-imgChatGptImageNov212026011742Pm1.jpg'),
    title: 'Pahami Ritme Tubuhmu.',
    body: 'Pantau progres mingguan dan target hidrasi personal secara presisi.',
  },
  {
    img: require('@/assets/photos/onboarding-3-imgChatGptImageNov212026040540Pm1.jpg'),
    title: 'Tumbuh Sehat & Berdampak.',
    body: 'Edukasi kebaikan minum bersama komunitas melalui program Duta.',
  },
];
const native = Platform.OS !== 'web';

export default function Onboarding() {
  const router = useRouter();
  const { replay } = useLocalSearchParams<{ replay?: string }>();
  const { isSignedIn } = useAuth();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 450, useNativeDriver: native }).start();
  }, [i, fade]);

  const finish = async () => {
    try {
      await AsyncStorage.setItem(ONBOARDED_KEY, '1');
    } catch {
      // non-critical; onboarding will simply show again
    }
    if (replay && isSignedIn) router.replace('/profile');
    else router.replace(isSignedIn ? '/home' : '/login');
  };
  const next = () => (i < SLIDES.length - 1 ? setI(i + 1) : finish());
  const slide = SLIDES[i];
  const bottomPad = Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 0) + 30;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <Image source={slide.img} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
      </Animated.View>
      <View style={styles.dim} />
      <View style={[styles.top, { paddingTop: Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12 }]}>
        <View style={styles.dots}>
          {SLIDES.map((_, k) => (
            <View key={k} style={[styles.dot, k === i && styles.dotOn]} />
          ))}
        </View>
        <Press haptics="light" onPress={finish} testID="onboarding-skip">
          <T w="medium" style={{ color: palette.white, fontSize: 15 }}>Lewati</T>
        </Press>
      </View>
      <Animated.View style={[styles.content, { paddingBottom: bottomPad, opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>
        <T w="medium" style={styles.title}>{slide.title}</T>
        <T style={styles.body}>{slide.body}</T>
        <Press testID="onboarding-next" haptics="medium" onPress={next} style={styles.btn}>
          <T style={{ color: palette.white, fontSize: 18 }}>{i === SLIDES.length - 1 ? (isSignedIn ? 'Selesai' : 'Mulai') : 'Lanjut'}</T>
        </Press>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.navy },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.15)' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 34 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.45)' },
  dotOn: { width: 26, backgroundColor: palette.white },
  content: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 34 },
  title: { color: palette.white, fontSize: 36, lineHeight: 43, maxWidth: 301 },
  body: { color: palette.white, fontSize: 20, marginTop: 8, maxWidth: 270, lineHeight: 26 },
  btn: { marginTop: 36, backgroundColor: palette.blue, height: 52, borderRadius: 50, alignItems: 'center', justifyContent: 'center', marginHorizontal: 22 },
});
