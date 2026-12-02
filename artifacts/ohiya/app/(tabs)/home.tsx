import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '@/constants/colors';
import { useHydration } from '@/context/HydrationContext';
import { useAppIdentity } from '@/context/AppIdentityContext';
import {
  addDays, currentStreak, dateKey, DRINKS, DrinkType, drinkLabel, fmtLongDate, fmtTime, nextReminder, startOfDay, totalBetween,
  hydrationStatus, hydrationStatusMessage,
} from '@/lib/hydration';
import { HydrationCircle } from '@/components/HydrationCircle';
import { LogSheet } from '@/components/LogSheet';
import { WeatherHeader } from '@/components/WeatherHeader';
import { StepsCompact } from '@/components/StepsCard';
import { useReminderInbox } from '@/context/ReminderInboxContext';
import { PullToRefreshControl, usePullToRefresh } from '@/components/PullToRefresh';
import { DrinkIcon, haptic, Icon, ICONS, LoadingScreen, Press, PrimaryButton, StorageBanner, T, Toast, useToast } from '@/components/ui';
import { useFamily } from '@/context/FamilyContext';
import { GoalCelebration } from '@/components/GoalCelebration';
import { crossedGoalTarget } from '@/lib/goal-celebration';

function relLabel(t: number) {
  const d = startOfDay(t);
  const today = startOfDay(Date.now());
  if (d === today) return 'Hari ini';
  if (d === addDays(today, -1)) return 'Kemarin';
  const x = new Date(t);
  return `${x.getDate()}/${x.getMonth() + 1}`;
}

function untilLabel(t: number) {
  const mins = Math.max(0, Math.round((t - Date.now()) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h}j ${m}m lagi` : `${m}m lagi`;
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, userId } = useAppIdentity();
  const { dashboard: familyDashboard, refetch: refreshFamily } = useFamily();
  const { status, entries, settings, updateSettings, todayTarget, targetFor, refresh: refreshHydration } = useHydration();
  const [sheet, setSheet] = useState<{ open: boolean; type: DrinkType }>({ open: false, type: 'water' });
  const [goalCelebrationVisible, setGoalCelebrationVisible] = useState(false);
  const previousGoal = useRef<{ owner: string; day: string; consumed: number; target: number } | null>(null);
  const celebrationStarted = useRef<string | null>(null);
  const celebrationOwner = useRef(userId);
  celebrationOwner.current = userId;
  const closeGoalCelebration = useCallback(() => setGoalCelebrationVisible(false), []);
  const toast = useToast();

  const today = startOfDay(Date.now());
  const consumed = useMemo(() => totalBetween(entries, today, addDays(today, 1)), [entries, today]);
  const streak = useMemo(() => currentStreak(entries, targetFor), [entries, targetFor]);
  const last = useMemo(() => entries.reduce<(typeof entries)[number] | null>((a, e) => (!a || e.timestamp > a.timestamp ? e : a), null), [entries]);
  const next = nextReminder(settings.reminder);
  const inbox = useReminderInbox();
  const unreadNudges = (familyDashboard?.reminders.filter((item) => !item.read && new Date(item.createdAt).getTime() <= Date.now()).length ?? 0) + inbox.messages.filter((item) => !item.read && item.timestamp <= Date.now()).length;
  const name = settings.displayName || user?.firstName || 'Teman';
  const hydrationMessage = hydrationStatusMessage(hydrationStatus(consumed, todayTarget));
  const celebrationDay = dateKey(Date.now());
  useEffect(() => {
    if (status !== 'ready' || !userId) return;
    const current = { owner: userId, day: celebrationDay, consumed, target: todayTarget };
    const previous = previousGoal.current;
    previousGoal.current = current;
    if (!crossedGoalTarget(previous, current)) return;
    const token = `${userId}:${celebrationDay}`;
    if (celebrationStarted.current === token) return;
    celebrationStarted.current = token;
    const storageKey = `ohiya:v1:goal-celebration:${userId}`;
    void AsyncStorage.getItem(storageKey).then(async (shownDay) => {
      if (shownDay === celebrationDay || celebrationOwner.current !== userId || dateKey(Date.now()) !== celebrationDay) return;
      await AsyncStorage.setItem(storageKey, celebrationDay);
      if (celebrationOwner.current === userId && dateKey(Date.now()) === celebrationDay) setGoalCelebrationVisible(true);
    }).catch(() => {
      if (celebrationOwner.current === userId && dateKey(Date.now()) === celebrationDay) setGoalCelebrationVisible(true);
    });
  }, [celebrationDay, consumed, status, todayTarget, userId]);

  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;
  const refreshPage = useCallback(async () => {
    await Promise.all([refreshHydration(), refreshFamily()]);
  }, [refreshHydration, refreshFamily]);
  const { refreshing, onRefresh } = usePullToRefresh(refreshPage);

  if (status === 'loading' || status === 'idle') {
    return <View style={[styles.root, { paddingTop: topPad }]}><LoadingScreen /></View>;
  }

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topPad }]}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        refreshControl={<PullToRefreshControl testID="refresh-home" refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <StorageBanner />
        <View style={styles.topRow}>
          <LinearGradient colors={[palette.gradStart, palette.gradEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.streak}>
            <T w="medium" style={{ color: palette.white, fontSize: 13 }}>
              {streak > 0 ? `${streak} Hari berturut-turut` : 'Mulai streak hari ini'}
            </T>
          </LinearGradient>
          <View style={{ flexDirection: 'row', gap: 15 }}>
            <Press testID="bell" onPress={() => router.navigate('/notifications')} style={styles.roundIcon} accessibilityLabel={unreadNudges ? `Notifikasi, ${unreadNudges} belum dibaca` : 'Notifikasi'}>
              <Icon src={ICONS.bellWhite} w={13} h={17} />
              {unreadNudges > 0 ? <View style={styles.notificationDot} /> : null}
            </Press>
            <Press
              testID="sound"
              haptics={null}
              onPress={async () => {
                const on = !settings.haptics;
                const ok = await updateSettings({ haptics: on });
                if (ok) {
                  haptic('medium', on);
                  toast.show(on ? 'Getaran umpan balik aktif' : 'Getaran umpan balik mati');
                }
              }}
              style={[styles.roundIcon, !settings.haptics && { backgroundColor: palette.lockedDeep }]}
              accessibilityLabel="Getaran umpan balik"
            >
              <Icon src={ICONS.soundWhite} w={17} h={13} />
            </Press>
          </View>
        </View>

        <WeatherHeader name={name} date={fmtLongDate(Date.now())} stepsControl={<StepsCompact onToast={(m, ok) => toast.show(m, ok ? 'ok' : 'err')} />} />

        <View style={{ marginTop: 18 }}>
          <HydrationCircle consumedMl={consumed} targetMl={todayTarget} />
        </View>
        <T style={styles.remaining}>{hydrationMessage}</T>
        <T style={{ textAlign: 'center', fontSize: 10, lineHeight: 14, color: palette.gray, marginTop: 4 }}>
          Berdasarkan minuman yang dicatat, bukan pengukuran urine atau status hidrasi.
        </T>

        <View style={styles.infoRow}>
          <View style={styles.infoBox}>
            <T w="light" style={styles.infoLabel}>Catatan Terakhir</T>
            <T style={styles.infoVal} numberOfLines={1}>
              {last ? `${relLabel(last.timestamp)} ${fmtTime(last.timestamp)} - ${drinkLabel(last.drinkType)}` : 'Belum ada'}
            </T>
          </View>
          <Press haptics="light" onPress={() => router.navigate('/notifications')} style={styles.infoBox}>
            <T w="light" style={styles.infoLabel}>Jadwal berikutnya</T>
            <T style={styles.infoVal} numberOfLines={1}>{next ? `${fmtTime(next)} (${untilLabel(next)})` : 'Belum diatur'}</T>
          </Press>
        </View>

        <View style={styles.drinks}>
          {DRINKS.map((d) => (
            <Press key={d.type} testID={`drink-${d.type}`} onPress={() => setSheet({ open: true, type: d.type })} style={{ alignItems: 'center', gap: 9 }}>
              <View style={styles.drinkBox}>
                <DrinkIcon type={d.type} size={34} />
              </View>
              <T w="light" style={styles.drinkLabel}>{d.label}</T>
            </Press>
          ))}
        </View>

        <Press testID="duta-banner" accessibilityLabel="Jadi Duta Sekarang" haptics="light" scaleTo={0.98} onPress={() => router.navigate('/duta')} style={styles.banner}>
          <Image
            source={require('@/assets/photos/duta-banner.png')}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            accessibilityLabel="Jadi Duta Sekarang. Sebarkan Kebaikan. Dapatkan Penghasilan."
          />
        </Press>

        <PrimaryButton testID="log-hydration" label="+ Catat Hidrasi" onPress={() => setSheet({ open: true, type: 'water' })} style={{ marginTop: 16 }} />
      </ScrollView>

      <LogSheet
        visible={sheet.open}
        initialType={sheet.type}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
        onSaved={(ok, msg) => toast.show(msg, ok ? 'ok' : 'err')}
      />
      <Toast msg={toast.msg} bottom={24} />
      <GoalCelebration visible={goalCelebrationVisible} onClose={closeGoalCelebration} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  content: { paddingHorizontal: 22, paddingBottom: 40 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  streak: { height: 35, borderRadius: 13, paddingHorizontal: 16, justifyContent: 'center', minWidth: 175 },
  roundIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: palette.blue, alignItems: 'center', justifyContent: 'center' },
  notificationDot: { position: 'absolute', top: -2, right: -2, width: 8, height: 8, borderRadius: 4, backgroundColor: palette.danger, borderWidth: 1, borderColor: palette.white },
  hello: { fontSize: 30, color: palette.navy, marginTop: 18 },
  date: { fontSize: 13, color: palette.gray, marginTop: 4 },
  remaining: { textAlign: 'center', color: palette.gray, fontSize: 13, marginTop: 10 },
  infoRow: { flexDirection: 'row', gap: 13, marginTop: 18 },
  infoBox: { flex: 1, backgroundColor: palette.chip, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 6, minHeight: 45 },
  infoLabel: { fontSize: 13, color: palette.gray },
  infoVal: { fontSize: 13, color: palette.gray },
  drinks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 },
  drinkBox: {
    width: 60, height: 56, borderRadius: 14, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 3, shadowOffset: { width: 1, height: 3 }, elevation: 2,
    borderWidth: Platform.OS === 'web' ? 1 : 0, borderColor: '#f0f0f0',
  },
  drinkLabel: { fontSize: 9, color: palette.gray },
  banner: { marginTop: 18, width: '100%', aspectRatio: 645 / 167, borderRadius: 22, overflow: 'hidden', backgroundColor: palette.bannerBlue },
});
