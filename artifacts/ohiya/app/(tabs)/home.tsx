import React, { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useUser } from '@clerk/expo';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '@/constants/colors';
import { useHydration } from '@/context/HydrationContext';
import {
  addDays, currentStreak, DRINKS, DrinkType, drinkLabel, fmtLongDate, fmtTime, nextReminder, startOfDay, totalBetween,
} from '@/lib/hydration';
import { HydrationCircle } from '@/components/HydrationCircle';
import { LogSheet } from '@/components/LogSheet';
import { Dialog, DrinkIcon, haptic, Icon, ICONS, LoadingScreen, Press, PrimaryButton, StorageBanner, T, Toast, useToast } from '@/components/ui';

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
  const { user } = useUser();
  const { status, entries, settings, updateSettings } = useHydration();
  const [sheet, setSheet] = useState<{ open: boolean; type: DrinkType }>({ open: false, type: 'water' });
  const [info, setInfo] = useState<null | 'duta' | 'reminder'>(null);
  const toast = useToast();

  const today = startOfDay(Date.now());
  const consumed = useMemo(() => totalBetween(entries, today, addDays(today, 1)), [entries, today]);
  const streak = useMemo(() => currentStreak(entries, settings.dailyTargetMl), [entries, settings.dailyTargetMl]);
  const last = useMemo(() => entries.reduce<(typeof entries)[number] | null>((a, e) => (!a || e.timestamp > a.timestamp ? e : a), null), [entries]);
  const next = nextReminder(settings.reminder);
  const name = settings.displayName || user?.firstName || 'Teman';
  const remaining = Math.max(0, settings.dailyTargetMl - consumed);

  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;

  if (status === 'loading' || status === 'idle') {
    return <View style={[styles.root, { paddingTop: topPad }]}><LoadingScreen /></View>;
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: topPad }]} contentInsetAdjustmentBehavior="automatic" showsVerticalScrollIndicator={false}>
        <StorageBanner />
        <View style={styles.topRow}>
          <LinearGradient colors={[palette.gradStart, palette.gradEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.streak}>
            <T w="medium" style={{ color: palette.white, fontSize: 13 }}>
              {streak > 0 ? `${streak} Hari berturut-turut` : 'Mulai streak hari ini'}
            </T>
          </LinearGradient>
          <View style={{ flexDirection: 'row', gap: 15 }}>
            <Press testID="bell" onPress={() => setInfo('reminder')} style={styles.roundIcon} accessibilityLabel="Pengingat">
              <Icon src={ICONS.bellWhite} w={13} h={17} />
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

        <T w="medium" style={styles.hello} numberOfLines={1}>
          Halo, <T w="medium" style={[styles.hello, { color: palette.blueBright }]}>{name}!</T>
        </T>
        <T style={styles.date}>{fmtLongDate(Date.now())}</T>

        <View style={{ marginTop: 18 }}>
          <HydrationCircle consumedMl={consumed} targetMl={settings.dailyTargetMl} />
        </View>
        <T style={styles.remaining}>
          {consumed === 0
            ? 'Belum ada catatan hari ini. Mulai dengan segelas air.'
            : remaining > 0
              ? `${remaining.toLocaleString('id-ID')} ml lagi menuju target`
              : 'Target hari ini tercapai. Hebat!'}
        </T>

        <View style={styles.infoRow}>
          <View style={styles.infoBox}>
            <T w="light" style={styles.infoLabel}>Catatan Terakhir</T>
            <T style={styles.infoVal} numberOfLines={1}>
              {last ? `${relLabel(last.timestamp)} ${fmtTime(last.timestamp)} - ${drinkLabel(last.drinkType)}` : 'Belum ada'}
            </T>
          </View>
          <Press haptics="light" onPress={() => setInfo('reminder')} style={styles.infoBox}>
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

        <Press testID="duta-banner" haptics="light" scaleTo={0.98} onPress={() => setInfo('duta')} style={styles.banner}>
          <Image source={require('@/assets/photos/home-imgChatGptImageNov212026040540Pm3.jpg')} style={styles.bannerImg} contentFit="cover" contentPosition="top" />
          <View style={styles.bannerText}>
            <T w="medium" style={{ color: palette.white, fontSize: 15 }}>Jadi Duta Sekarang!</T>
            <T w="medium" style={{ color: palette.white, fontSize: 13 }}>Sebarkan Kebaikan</T>
            <T w="medium" style={{ color: palette.white, fontSize: 13 }}>Dapatkan Penghasilan.</T>
          </View>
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
      <Dialog
        visible={info === 'duta'}
        title="Program Duta Ohiya!"
        message="Program Duta adalah komunitas untuk menyebarkan kebiasaan minum yang baik. Pendaftaran dan fitur penghasilan belum tersedia di aplikasi ini. Kami akan mengabarkannya di pembaruan berikutnya."
        onConfirm={() => setInfo(null)}
      />
      <Dialog
        visible={info === 'reminder'}
        title="Jadwal pengingat"
        message={
          settings.reminder.enabled
            ? `Jadwal: setiap ${settings.reminder.intervalHours} jam, ${String(settings.reminder.startHour).padStart(2, '0')}:00 - ${String(settings.reminder.endHour).padStart(2, '0')}:00. Jadwal ditampilkan di dalam aplikasi saja; Ohiya! belum mengirim notifikasi ke ponselmu.`
            : 'Jadwal pengingat belum aktif. Atur di Profile untuk melihat jadwal minum berikutnya di halaman ini.'
        }
        confirmLabel={settings.reminder.enabled ? 'Mengerti' : 'Atur di Profile'}
        onConfirm={() => {
          const go = !settings.reminder.enabled;
          setInfo(null);
          if (go) router.navigate('/profile');
        }}
        cancelLabel={settings.reminder.enabled ? undefined : 'Nanti'}
        onCancel={() => setInfo(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  content: { paddingHorizontal: 22, paddingBottom: 40 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  streak: { height: 35, borderRadius: 13, paddingHorizontal: 16, justifyContent: 'center', minWidth: 175 },
  roundIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: palette.blue, alignItems: 'center', justifyContent: 'center' },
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
  banner: { marginTop: 18, height: 86, borderRadius: 22, overflow: 'hidden', flexDirection: 'row', backgroundColor: palette.bannerBlue },
  bannerImg: { width: '47%', height: '100%' },
  bannerText: { flex: 1, justifyContent: 'center', paddingHorizontal: 12 },
});
