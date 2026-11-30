import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { useAppIdentity } from '@/context/AppIdentityContext';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '@/constants/colors';
import { Press, T } from '@/components/ui';
import { DutaCrown } from '@/components/DutaCrown';

const TABS = [
  { name: 'home', label: 'Hari ini', on: require('@/assets/figma/home-imgWaterDrop.svg'), off: require('@/assets/figma/profile-imgWaterDrop1.svg'), sf: 'drop', w: 18, h: 23 },
  { name: 'performa', label: 'Performa', on: require('@/assets/figma/insights-imgLineChart.svg'), off: require('@/assets/figma/home-imgLineChart.svg'), sf: 'chart.xyaxis.line', sfOn: 'chart.xyaxis.line', w: 22, h: 22 },
  { name: 'duta', label: 'Duta', on: null, off: null, sf: 'crown', w: 24, h: 20 },
  { name: 'keluarga', label: 'Keluarga', on: null, off: null, sf: 'person.2', w: 22, h: 22 },
  { name: 'profile', label: 'Profile', on: require('@/assets/figma/profile-imgProfile.svg'), off: require('@/assets/figma/home-imgProfile.svg'), sf: 'person', w: 22, h: 22 },
] as const;

function NativeTabLayout() {
  return (
    <NativeTabs tintColor={palette.blue}>
      {TABS.map((t) => (
        <NativeTabs.Trigger key={t.name} name={t.name}>
          <NativeTabs.Trigger.Icon sf={{ default: t.sf, selected: ('sfOn' in t ? t.sfOn : `${t.sf}.fill`) as never }} />
          <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}

function OhiyaTabBar({ index }: { index: number }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  return (
    <View style={[styles.bar, isWeb ? { height: 84 } : { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {TABS.map((t, i) => {
        const on = i === index;
        return (
          <Press
            key={t.name}
            testID={`tab-${t.name}`}
            haptics="select"
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
            onPress={() => router.navigate(`/${t.name}`)}
            style={styles.item}
          >
            <View style={[styles.circle, on && styles.circleOn]}>
              {t.on && t.off
                ? <Image source={on ? t.on : t.off} style={{ width: t.w, height: t.h }} contentFit="contain" />
                : t.name === 'duta'
                  ? <DutaCrown on={on} size={t.w} />
                  : <Feather name="users" size={20} color={on ? palette.white : palette.blue} />}
            </View>
            <T w={on ? 'regular' : 'light'} numberOfLines={1} style={[styles.label, on && { color: palette.navy }]}>{t.label}</T>
          </Press>
        );
      })}
    </View>
  );
}

function ClassicTabLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: palette.white } }}
      tabBar={(p) => <OhiyaTabBar index={p.state.index} />}
    >
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}

export default function TabLayout() {
  const { isLoaded, isSignedIn } = useAppIdentity();
  if (!isLoaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.white }}>
        <ActivityIndicator color={palette.blue} />
      </View>
    );
  }
  if (!isSignedIn) return <Redirect href="/login" />;
  if (isLiquidGlassAvailable()) return <NativeTabLayout />;
  return <ClassicTabLayout />;
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', justifyContent: 'space-around', backgroundColor: palette.white, paddingTop: 10, paddingHorizontal: 6,
  },
  item: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  circle: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 4 }, elevation: 4,
  },
  circleOn: { backgroundColor: palette.blue },
  label: { fontSize: 12, color: palette.gray },
});
