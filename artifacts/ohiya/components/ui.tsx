import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  PressableProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextProps,
  View,
  ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, palette } from '@/constants/colors';
import { DrinkType } from '@/lib/hydration';
import { useHydration } from '@/context/HydrationContext';

/* ---------- Haptics ---------- */
export type HapticKind = 'light' | 'medium' | 'success' | 'warning' | 'select';
export function haptic(kind: HapticKind, enabled = true) {
  if (!enabled || Platform.OS === 'web') return;
  if (kind === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else if (kind === 'warning') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  else if (kind === 'select') void Haptics.selectionAsync();
  else void Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
}
export function useHaptic() {
  const { settings } = useHydration();
  return (k: HapticKind) => haptic(k, settings.haptics);
}

/* ---------- Text ---------- */
type Weight = keyof typeof fonts;
export function T({ w = 'regular', style, ...rest }: TextProps & { w?: Weight }) {
  return <Text {...rest} style={[{ fontFamily: fonts[w], color: palette.navy }, style]} />;
}

/* ---------- Press feedback ---------- */
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Press({
  style,
  children,
  haptics = 'light',
  scaleTo = 0.96,
  onPress,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  haptics?: HapticKind | null;
  scaleTo?: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: Platform.OS !== 'web', speed: 40, bounciness: 6 }).start();
  return (
    <AnimatedPressable
      {...rest}
      accessibilityRole={rest.accessibilityRole ?? 'button'}
      accessibilityState={{ ...rest.accessibilityState, disabled: !!rest.disabled }}
      style={[style, { transform: [{ scale }] }, rest.disabled ? { opacity: 0.5 } : null]}
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      onPress={(e) => {
        if (haptics) haptic(haptics);
        onPress?.(e);
      }}
    >
      {children}
    </AnimatedPressable>
  );
}

/* ---------- Drink icons (composed from Figma SVG parts) ---------- */
const DRINK_SRC: Record<DrinkType, number> = {
  water: require('@/assets/drinks/water.svg'),
  coffee: require('@/assets/drinks/coffee.svg'),
  tea: require('@/assets/drinks/tea.svg'),
  milk: require('@/assets/drinks/milk.svg'),
  soda: require('@/assets/drinks/soda.svg'),
};
export function DrinkIcon({ type, size = 34 }: { type: DrinkType; size?: number }) {
  return <Image source={DRINK_SRC[type]} style={{ width: size, height: size }} contentFit="contain" />;
}

export const ICONS = {
  chevron: require('@/assets/figma/profile-imgChevron.svg'),
  minus: require('@/assets/figma/profile-imgMinus.svg'),
  plus: require('@/assets/figma/profile-imgPlus.svg'),
  lock: require('@/assets/figma/profile-imgTerkunci.svg'),
  clock: require('@/assets/figma/profile-imgClock.svg'),
  sound: require('@/assets/figma/profile-imgGroup7.svg'),
  bellWhite: require('@/assets/figma/home-imgGroup6.svg'),
  soundWhite: require('@/assets/figma/home-imgGroup7.svg'),
  dropWhiteBig: require('@/assets/figma/profile-imgWaterDrop.svg'),
  glass: require('@/assets/figma/profile-imgGelasKecil.svg'),
  arrowUp: require('@/assets/figma/insights-imgIcon.svg'),
  prev: require('@/assets/figma/history-imgVector3.svg'),
  next: require('@/assets/figma/history-imgVector4.svg'),
};
export function Icon({ src, size = 16, w, h }: { src: number; size?: number; w?: number; h?: number }) {
  return <Image source={src} style={{ width: w ?? size, height: h ?? size, ...(src === ICONS.next ? { transform: [{ rotate: '180deg' }] } : {}) }} contentFit="contain" />;
}

/* ---------- Buttons ---------- */
export function PrimaryButton({ label, onPress, disabled, style, testID }: { label: string; onPress: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <Press testID={testID} onPress={onPress} disabled={disabled} haptics="medium" style={[s.primary, style]}>
      <T style={s.primaryText}>{label}</T>
    </Press>
  );
}
export function GhostButton({ label, onPress, tone = 'blue', style }: { label: string; onPress: () => void; tone?: 'blue' | 'danger'; style?: StyleProp<ViewStyle> }) {
  return (
    <Press onPress={onPress} style={[s.ghost, tone === 'danger' && { backgroundColor: palette.dangerSoft }, style]}>
      <T w="medium" style={{ color: tone === 'danger' ? palette.danger : palette.blue, fontSize: 14 }}>{label}</T>
    </Press>
  );
}

/* ---------- Sheet ---------- */
export function Sheet({ visible, onClose, children, title, keyboardAware = false }: { visible: boolean; onClose: () => void; children: React.ReactNode; title?: string; keyboardAware?: boolean }) {
  const insets = useSafeAreaInsets();
  const Container = keyboardAware && Platform.OS !== 'web' ? KeyboardAvoidingView : View;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Container style={s.sheetWrap} {...(keyboardAware && Platform.OS !== 'web' ? { behavior: 'padding' as const } : {})}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Tutup" />
        <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 16) + 8 }]}>
          <View style={s.grabber} />
          {title ? <T w="medium" style={s.sheetTitle}>{title}</T> : null}
          {children}
        </View>
      </Container>
    </Modal>
  );
}

/* ---------- Dialogs (cross-platform; Alert buttons don't work on web) ---------- */
export function Dialog({
  visible, title, message, confirmLabel = 'Mengerti', cancelLabel, destructive, onConfirm, onCancel,
}: {
  visible: boolean; title: string; message: string; confirmLabel?: string; cancelLabel?: string; destructive?: boolean;
  onConfirm: () => void; onCancel?: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel ?? onConfirm}>
      <View style={s.dialogWrap}>
        <View style={s.dialog}>
          <T w="medium" style={{ fontSize: 20, color: palette.ink }}>{title}</T>
          <ScrollView style={{ flexShrink: 1, marginTop: 8 }}>
            <T style={{ fontSize: 14, color: palette.gray, lineHeight: 20 }}>{message}</T>
          </ScrollView>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20, justifyContent: 'flex-end' }}>
            {cancelLabel && onCancel ? <GhostButton label={cancelLabel} onPress={onCancel} /> : null}
            <Press
              onPress={onConfirm}
              haptics={destructive ? 'warning' : 'light'}
              style={[s.ghost, { backgroundColor: destructive ? palette.danger : palette.blue }]}
            >
              <T w="medium" style={{ color: palette.white, fontSize: 14 }}>{confirmLabel}</T>
            </Press>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/* ---------- Toast ---------- */
export function useToast() {
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (text: string, tone: 'ok' | 'err' = 'ok') => {
    if (timer.current) clearTimeout(timer.current);
    setMsg({ text, tone });
    timer.current = setTimeout(() => setMsg(null), 2400);
  };
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return { msg, show };
}
export function Toast({ msg, bottom = 120 }: { msg: { text: string; tone: 'ok' | 'err' } | null; bottom?: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: msg ? 1 : 0, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [msg, a]);
  if (!msg) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[s.toast, { bottom, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }, msg.tone === 'err' && { backgroundColor: palette.danger }]}
    >
      <T w="medium" style={{ color: palette.white, fontSize: 14 }}>{msg.text}</T>
    </Animated.View>
  );
}

/* ---------- Storage states ---------- */
export function StorageBanner() {
  const { error, status, retry } = useHydration();
  if (!error) return null;
  return (
    <View style={s.banner}>
      <T style={{ flex: 1, color: palette.danger, fontSize: 13 }}>{error}</T>
      {status === 'error' ? <GhostButton label="Coba lagi" tone="danger" onPress={retry} /> : null}
    </View>
  );
}

export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const a = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(a, { toValue: 0.4, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a]);
  return <Animated.View style={[{ backgroundColor: palette.mist, borderRadius: 15, opacity: a }, style]} />;
}

export function LoadingScreen() {
  return (
    <View style={{ padding: 20, gap: 16 }}>
      <Skeleton style={{ height: 35, width: 175 }} />
      <Skeleton style={{ height: 40, width: 220 }} />
      <Skeleton style={{ height: 256, width: 256, borderRadius: 128, alignSelf: 'center' }} />
      <Skeleton style={{ height: 56 }} />
      <Skeleton style={{ height: 56 }} />
    </View>
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
      <T w="medium" style={{ flex: 1, fontSize: 18, color: palette.ink }}>{children}</T>
      {right}
    </View>
  );
}

export const s = StyleSheet.create({
  primary: { backgroundColor: palette.blue, height: 54, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: palette.white, fontSize: 20 },
  ghost: { backgroundColor: palette.mist, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: palette.scrim },
  sheet: { backgroundColor: palette.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 22, paddingTop: 10, maxHeight: '92%' },
  grabber: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: palette.line, marginBottom: 14 },
  sheetTitle: { fontSize: 22, color: palette.navy, marginBottom: 14 },
  dialogWrap: { flex: 1, backgroundColor: palette.scrim, justifyContent: 'center', padding: 28 },
  dialog: { backgroundColor: palette.white, borderRadius: 22, padding: 22, maxWidth: 420, maxHeight: '90%', width: '100%', alignSelf: 'center' },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: palette.navy, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 24 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: palette.dangerSoft, padding: 12, borderRadius: 15, marginBottom: 12 },
  card: { backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, borderRadius: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  divider: { height: 1, backgroundColor: palette.line },
});
