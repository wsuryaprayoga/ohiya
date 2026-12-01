import React, { useCallback, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dialog, Press, T, Toast, useToast } from '@/components/ui';
import { palette } from '@/constants/colors';
import { useAppIdentity } from '@/context/AppIdentityContext';
import { useFamily } from '@/context/FamilyContext';
import { useHydration } from '@/context/HydrationContext';
import { useReminderInbox } from '@/context/ReminderInboxContext';
import { fmtTime } from '@/lib/hydration';
import { chronologicalInbox } from '@/lib/reminder-inbox';
import { PullToRefreshControl, usePullToRefresh } from '@/components/PullToRefresh';

const receivedAt = (timestamp: number) => {
  const day = new Date(timestamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  return `${day} · ${fmtTime(timestamp)}`;
};

export default function Notifications() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { isSignedIn, isDemo } = useAppIdentity();
  const fam = useFamily();
  const inbox = useReminderInbox();
  const { refresh: refreshHydration } = useHydration();
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [marking, setMarking] = useState(false);
  const reminders = chronologicalInbox([
    ...(fam.dashboard?.reminders ?? []).map((r) => ({
      id: `family-${r.id}`, timestamp: new Date(r.createdAt).getTime(), read: r.read,
      title: `@${r.username} mengingatkanmu minum`, icon: 'zap' as const,
      note: r.pushStatus === 'failed' ? ' · push tidak terkirim' : '',
    })),
    ...inbox.messages.map((r) => ({
      ...r, title: 'Saatnya minum air', icon: 'droplet' as const, note: '',
    })),
  ], Date.now());
  const unread = reminders.filter((r) => !r.read).length;
  const refreshPage = useCallback(async () => {
    await Promise.all([refreshHydration(), fam.refetch()]);
  }, [refreshHydration, fam.refetch]);
  const { refreshing, onRefresh } = usePullToRefresh(refreshPage);
  const markRead = async () => {
    setMarking(true);
    const [localOK, familyError] = await Promise.all([
      inbox.messages.some((r) => !r.read) ? inbox.markRead() : Promise.resolve(true),
      fam.dashboard?.reminders.some((r) => !r.read) ? fam.act({ action: 'read_reminders' }) : Promise.resolve(null),
    ]);
    const error = familyError || (!localOK ? 'Pengingat belum dapat ditandai dibaca.' : null);
    setMarking(false);
    toast.show(error ?? 'Notifikasi ditandai sudah dibaca.', error ? 'err' : 'ok');
  };
  const pushAction = async (enabled: boolean) => {
    const error = await fam.setPushEnabled(enabled);
    toast.show(error ?? (enabled ? 'Push perangkat ini diaktifkan.' : 'Push semua perangkat dinonaktifkan.'), error ? 'err' : 'ok');
  };
  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12, paddingBottom: Math.max(insets.bottom, 24) + 24 }}
        refreshControl={<PullToRefreshControl testID="refresh-notifications" refreshing={refreshing} onRefresh={onRefresh} />}>
        <View style={styles.header}>
          <Press testID="notifications-back" accessibilityLabel="Kembali" onPress={() => router.canGoBack() ? router.back() : router.replace('/home')} style={styles.iconButton}>
            <Feather name="arrow-left" size={21} color={palette.navy} />
          </Press>
          <T w="medium" style={{ flex: 1, fontSize: 25 }}>Notifikasi</T>
          <Press testID="notification-settings" accessibilityLabel="Pengaturan pengingat minum" onPress={() => router.push('/profile')} style={styles.iconButton}>
            <Feather name="settings" size={20} color={palette.blue} />
          </Press>
        </View>
        {!isDemo && isSignedIn ? (
          <View style={styles.pushRow}>
            <Feather name="bell" size={16} color={palette.blue} />
            <T style={{ flex: 1, fontSize: 12, color: palette.gray }}>Push {fam.pushEnabled ? 'aktif' : 'nonaktif'}</T>
            {Platform.OS !== 'web' ? (
              <Press testID="notifications-push-toggle" disabled={fam.pushBusy} style={styles.action}
                onPress={() => fam.pushEnabled ? setConfirmDisable(true) : void pushAction(true)}>
                <T style={styles.link}>{fam.pushBusy ? 'Memproses...' : fam.pushEnabled ? 'Matikan' : 'Aktifkan'}</T>
              </Press>
            ) : <T style={styles.small}>Atur di aplikasi ponsel</T>}
          </View>
        ) : null}
        <View style={styles.heading}>
          <T style={{ flex: 1, fontSize: 12, color: palette.slate }}>{unread ? `${unread} belum dibaca` : 'Semua notifikasi'}</T>
          {unread > 0 ? <Press testID="notifications-mark-read" disabled={fam.busy || marking} onPress={() => void markRead()} style={styles.action}><T style={styles.link}>Tandai dibaca</T></Press> : null}
        </View>
        {inbox.error ? <T accessibilityRole="alert" style={styles.error}>{inbox.error}</T> : null}
        {fam.error ? <View><T accessibilityRole="alert" style={styles.error}>{fam.error}</T><Press onPress={fam.refetch} style={styles.action}><T style={styles.link}>Coba lagi</T></Press></View> : null}
        {!isSignedIn && !isDemo ? (
          <View style={styles.empty}><T>Masuk untuk melihat notifikasi.</T><Press onPress={() => router.navigate('/login')} style={styles.action}><T style={styles.link}>Masuk</T></Press></View>
        ) : reminders.length ? reminders.map((r) => (
          <View key={r.id} testID={`notification-${r.id}`} style={[styles.message, !r.read && styles.unread]}>
            <View style={styles.iconButton}><Feather name={r.icon} size={18} color={palette.blue} /></View>
            <View style={{ flex: 1 }}>
              <T w="medium" style={{ fontSize: 13, color: palette.ink }}>{r.title}</T>
              <T style={styles.small}>{receivedAt(r.timestamp)}{r.note}</T>
            </View>
            {!r.read ? <View accessibilityLabel="Belum dibaca" style={styles.dot} /> : null}
          </View>
        )) : <View style={styles.empty}>
          <Feather name="inbox" size={27} color={palette.blue} />
          <T w="medium" style={{ marginTop: 12 }}>{fam.isLoading ? 'Memuat notifikasi...' : 'Belum ada notifikasi'}</T>
          <T style={[styles.small, { textAlign: 'center' }]}>Pengingat minum dan nudge keluarga akan muncul di sini.</T>
        </View>}
      </ScrollView>
      <Dialog visible={confirmDisable} title="Matikan notifikasi push?" message="Nudge tidak akan berbunyi di semua perangkat akun ini. Kotak masuk tetap tersedia."
        confirmLabel="Matikan" cancelLabel="Batal" onCancel={() => setConfirmDisable(false)}
        onConfirm={() => { setConfirmDisable(false); void pushAction(false); }} />
      <Toast msg={toast.msg} bottom={24} />
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  iconButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.mist },
  pushRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  heading: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 8 },
  action: { paddingVertical: 12, paddingHorizontal: 8, minHeight: 44, justifyContent: 'center' },
  link: { color: palette.blue, fontSize: 12 },
  small: { fontSize: 11.5, color: palette.slate, marginTop: 5 },
  error: { color: palette.danger, fontSize: 12, marginVertical: 10 },
  message: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 8, padding: 13, borderWidth: 1, borderColor: palette.line, borderRadius: 16 },
  unread: { borderColor: palette.mistBorder, backgroundColor: palette.mist },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.blue },
  empty: { alignItems: 'center', padding: 24, marginTop: 12, borderRadius: 18, backgroundColor: palette.chip },
});
