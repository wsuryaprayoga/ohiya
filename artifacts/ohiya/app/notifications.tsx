import React, { useCallback } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Press, T, Toast, useToast } from '@/components/ui';
import { palette } from '@/constants/colors';
import { useAppIdentity } from '@/context/AppIdentityContext';
import { useFamily } from '@/context/FamilyContext';
import { useHydration } from '@/context/HydrationContext';
import { fmtTime, nextReminder } from '@/lib/hydration';
import { PullToRefreshControl, usePullToRefresh } from '@/components/PullToRefresh';

const ago = (iso: string) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return 'baru saja';
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.round(mins / 60);
  return hours < 24 ? `${hours} jam lalu` : `${Math.round(hours / 24)} hari lalu`;
};

export default function Notifications() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { isSignedIn, isDemo } = useAppIdentity();
  const fam = useFamily();
  const { settings, refresh: refreshHydration } = useHydration();
  const reminders = fam.dashboard?.reminders ?? [];
  const unread = reminders.filter((item) => !item.read);
  const next = nextReminder(settings.reminder);
  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;
  const refreshPage = useCallback(async () => {
    await Promise.all([refreshHydration(), fam.refetch()]);
  }, [refreshHydration, fam.refetch]);
  const { refreshing, onRefresh } = usePullToRefresh(refreshPage);

  const markRead = async () => {
    const error = await fam.act({ action: 'read_reminders' });
    toast.show(error ?? 'Nudge ditandai sudah dibaca.', error ? 'err' : 'ok');
  };

  const pushAction = async (enabled: boolean) => {
    const error = await fam.setPushEnabled(enabled);
    toast.show(error ?? (enabled
      ? 'Notifikasi push diaktifkan pada perangkat ini.'
      : 'Notifikasi push dinonaktifkan pada semua perangkat akun ini.'), error ? 'err' : 'ok');
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topPad, paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 20) + 28 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<PullToRefreshControl testID="refresh-notifications" refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.header}>
          <Press testID="notifications-back" accessibilityLabel="Kembali" onPress={() => router.back()} style={styles.back}>
            <Feather name="arrow-left" size={20} color={palette.navy} />
          </Press>
          <View style={{ flex: 1 }}>
            <T w="medium" style={styles.title}>Notifikasi</T>
            <T style={styles.subtitle}>Nudge masuk dan pengaturan bunyi push.</T>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <View style={styles.icon}><Feather name="droplet" size={17} color={palette.blue} /></View>
            <T w="medium" style={styles.cardTitle}>Pengingat minum</T>
          </View>
          <T style={styles.body}>
            {settings.reminder.enabled
              ? `Pengingat setiap ${settings.reminder.intervalHours} jam, pukul ${String(settings.reminder.startHour).padStart(2, '0')}:00–${String(settings.reminder.endHour).padStart(2, '0')}:00. Pengingat ini hanya ditampilkan di dalam aplikasi.`
              : 'Pengingat jadwal belum aktif. Atur waktu pengingat dari Profil.'}
          </T>
          <T style={styles.small}>{next ? `Jadwal berikutnya: ${fmtTime(next)}` : 'Belum ada jadwal berikutnya.'}</T>
          {!settings.reminder.enabled ? (
            <Press testID="notifications-reminder-settings" onPress={() => router.navigate('/profile')} style={styles.linkButton}>
              <T w="medium" style={styles.linkText}>Atur di Profil</T>
              <Feather name="arrow-up-right" size={14} color={palette.blue} />
            </Press>
          ) : null}
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <View style={styles.icon}><Feather name="bell" size={17} color={palette.blue} /></View>
            <T w="medium" style={styles.cardTitle}>Nudge keluarga</T>
            {fam.pushEnabled ? <T style={styles.active}>Aktif</T> : null}
          </View>
          <T style={styles.body}>
            {isDemo
              ? 'Mode demo hanya menyimulasikan nudge di aplikasi ini. Notifikasi tidak dikirim ke perangkat lain.'
              : Platform.OS === 'web'
                ? 'Push hanya dapat diaktifkan dari aplikasi Android atau iOS. Nudge tetap terlihat di kotak masuk ini.'
                : fam.pushEnabled
                  ? 'Perangkat ini dapat menerima nudge meski Ohiya! tertutup. Bunyi mengikuti pengaturan senyap dan fokus perangkat.'
                  : 'Aktifkan push agar perangkat dapat berbunyi saat menerima nudge, termasuk ketika aplikasi tertutup.'}
          </T>
          {!isDemo && isSignedIn && Platform.OS !== 'web' ? (
            <Press
              testID={fam.pushEnabled ? 'notifications-push-disable' : 'notifications-push-enable'}
              disabled={fam.pushBusy}
              onPress={() => void pushAction(!fam.pushEnabled)}
              style={[styles.actionButton, fam.pushBusy && { opacity: 0.6 }]}
            >
              <Feather name={fam.pushEnabled ? 'bell-off' : 'bell'} size={16} color={palette.white} />
              <T w="medium" style={styles.actionText}>
                {fam.pushBusy ? 'Memproses...' : fam.pushEnabled ? 'Matikan push semua perangkat' : 'Aktifkan push perangkat ini'}
              </T>
            </Press>
          ) : null}
          {!isDemo && !isSignedIn ? (
            <T style={styles.small}>Masuk untuk mengelola push Keluarga.</T>
          ) : null}
        </View>

        <View style={styles.inboxHeading}>
          <View style={{ flex: 1 }}>
            <T w="medium" style={styles.cardTitle}>Kotak masuk nudge</T>
            <T style={styles.small}>{unread.length ? `${unread.length} belum dibaca` : 'Semua nudge terbaru dari pasangan keluarga.'}</T>
          </View>
          {unread.length > 0 ? (
            <Press testID="notifications-mark-read" disabled={fam.busy} onPress={() => void markRead()} style={styles.markRead}>
              <T w="medium" style={styles.linkText}>Tandai dibaca</T>
            </Press>
          ) : null}
        </View>
        {!isDemo && !isSignedIn ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}><Feather name="user" size={22} color={palette.blue} /></View>
            <T w="medium" style={styles.emptyTitle}>Masuk untuk melihat nudge</T>
            <T style={styles.body}>Kotak masuk Keluarga tersedia setelah kamu masuk ke akun.</T>
            <Press testID="notifications-sign-in" onPress={() => router.navigate('/login')} style={styles.linkButton}>
              <T w="medium" style={styles.linkText}>Masuk</T>
              <Feather name="arrow-up-right" size={14} color={palette.blue} />
            </Press>
          </View>
        ) : fam.isLoading ? (
          <View style={styles.card}><T style={styles.body}>Memuat kotak masuk...</T></View>
        ) : fam.error ? (
          <View style={styles.card}>
            <T style={[styles.body, { color: palette.danger }]}>{fam.error}</T>
            <Press testID="notifications-retry" onPress={fam.refetch} style={styles.linkButton}>
              <T w="medium" style={styles.linkText}>Coba lagi</T>
            </Press>
          </View>
        ) : reminders.length ? reminders.map((reminder) => (
          <View key={reminder.id} testID={`notification-${reminder.id}`} style={[styles.reminder, !reminder.read && styles.unread]}>
            <View style={styles.reminderIcon}><Feather name="bell" size={16} color={palette.blue} /></View>
            <View style={{ flex: 1 }}>
              <T w="medium" style={styles.reminderTitle}>@{reminder.username} mengingatkanmu minum</T>
              <T style={styles.small}>{ago(reminder.createdAt)}{reminder.pushStatus === 'failed' ? ' · push tidak terkirim' : ''}</T>
            </View>
            {!reminder.read ? <View style={styles.unreadDot} /> : null}
          </View>
        )) : (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}><Feather name="inbox" size={22} color={palette.blue} /></View>
            <T w="medium" style={styles.emptyTitle}>Belum ada nudge</T>
            <T style={styles.body}>Nudge dari pasangan Keluarga akan muncul di sini.</T>
          </View>
        )}
      </ScrollView>
      <Toast msg={toast.msg} bottom={24} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  content: { paddingHorizontal: 22 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: palette.mist },
  title: { fontSize: 25, color: palette.navy },
  subtitle: { marginTop: 2, fontSize: 13, color: palette.gray },
  card: { marginTop: 12, borderWidth: 1, borderColor: palette.line, borderRadius: 18, padding: 16, backgroundColor: palette.white },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, color: palette.navy },
  body: { fontSize: 13, color: palette.gray, lineHeight: 19, marginTop: 8 },
  small: { fontSize: 11.5, color: palette.slate, marginTop: 6 },
  active: { marginLeft: 'auto', fontSize: 11, color: palette.blueDeep, backgroundColor: palette.mist, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 },
  actionButton: { minHeight: 44, marginTop: 14, borderRadius: 14, backgroundColor: palette.blue, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14 },
  actionText: { fontSize: 13, color: palette.white },
  linkButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  linkText: { fontSize: 12, color: palette.blue },
  inboxHeading: { flexDirection: 'row', alignItems: 'center', marginTop: 24, marginBottom: 8 },
  markRead: { padding: 8 },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 8, padding: 13, borderWidth: 1, borderColor: palette.line, borderRadius: 16, backgroundColor: palette.white },
  unread: { borderColor: palette.mistBorder, backgroundColor: palette.mist },
  reminderIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.white },
  reminderTitle: { fontSize: 13, color: palette.ink },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.blue },
  empty: { alignItems: 'center', padding: 24, marginTop: 8, borderRadius: 18, backgroundColor: palette.chip },
  emptyIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { marginTop: 10, fontSize: 15, color: palette.navy },
});
