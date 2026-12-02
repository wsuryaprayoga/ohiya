import React, { useCallback, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppIdentity } from '@/context/AppIdentityContext';
import * as StoreReview from 'expo-store-review';
import {
  getGetAnalyticsConsentQueryKey,
  useGetAnalyticsConsent,
  useGrantAnalyticsConsent,
  useRevokeAnalyticsConsent,
} from '@workspace/api-client-react';
import { ANALYTICS_NOTICE_VERSION } from '@workspace/api-zod';
import { fonts, palette } from '@/constants/colors';
import { useHydration } from '@/context/HydrationContext';
import { useFamily } from '@/context/FamilyContext';
import { useSteps } from '@/context/StepsContext';
import { useDuta } from '@/context/DutaContext';
import { AchievementBadges } from '@/components/AchievementBadges';
import {
  bestStreak, daysTargetMet, fmtLiters, pad, Settings, targetForDay, TARGET_MAX, TARGET_MIN, TARGET_STEP,
} from '@/lib/hydration';
import { isValidUsername, normalizeUsername } from '@/lib/family';
import {
  Dialog, GhostButton, Icon, ICONS, LoadingScreen, Press, PrimaryButton, Sheet, StorageBanner, T, Toast, useHaptic, useToast,
} from '@/components/ui';
import { PullToRefreshControl, usePullToRefresh } from '@/components/PullToRefresh';
import { BodyProfileSheet, bodySummary } from '@/components/BodyProfileSheet';
import { akgWaterReference } from '@/lib/hydration-knowledge';
import { weatherLocationKeyFor } from '@/lib/weather-history';

type Info = { title: string; message: string } | null;
type SheetKind = null | 'body' | 'reminder' | 'family-username';

function Row({ label, sub, value, onPress, right, icon, testID }: { label: string; sub?: string; value?: string; onPress?: () => void; right?: React.ReactNode; icon?: React.ReactNode; testID?: string }) {
  const inner = (
    <View style={styles.row}>
      {icon}
      <View style={{ flex: 1 }}>
        <T w="medium" style={styles.rowLabel}>{label}</T>
        {sub ? <T style={styles.rowSub}>{sub}</T> : null}
      </View>
      {value ? <T style={styles.rowVal}>{value}</T> : null}
      {right}
      {onPress ? <Icon src={ICONS.chevron} size={16} /> : null}
    </View>
  );
  return onPress ? <Press testID={testID} haptics="light" scaleTo={0.98} onPress={onPress}>{inner}</Press> : inner;
}
const Divider = () => <View style={styles.divider} />;
const SoonTag = () => (
  <View style={styles.soon}>
    <Icon src={ICONS.lock} size={12} />
    <T w="medium" style={{ fontSize: 10, color: palette.blue }}>Segera</T>
  </View>
);

function SettingSwitch({ value, onValueChange, testID, disabled }: { value: boolean; onValueChange: (value: boolean) => void; testID?: string; disabled?: boolean }) {
  return (
    <View style={[styles.switchShell, disabled && { opacity: 0.55 }]}>
      <Switch
        testID={testID}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: palette.white, false: palette.white }}
        ios_backgroundColor={palette.white}
        thumbColor={value ? palette.blueBright : palette.gray}
        style={{ transform: [{ scale: 0.88 }] }}
      />
    </View>
  );
}

function Stepper({ value, onChange, min, max, step = 1, suffix }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; suffix: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Press haptics="select" disabled={value <= min} onPress={() => onChange(Math.max(min, value - step))} style={[styles.stepBtn, { backgroundColor: palette.white }]}>
        <Icon src={ICONS.minus} size={18} />
      </Press>
      <T w="medium" style={{ fontSize: 18, color: palette.blue, minWidth: 70, textAlign: 'center' }}>{pad(value)}{suffix}</T>
      <Press haptics="select" disabled={value >= max} onPress={() => onChange(Math.min(max, value + step))} style={styles.stepBtn}>
        <Icon src={ICONS.plus} size={18} />
      </Press>
    </View>
  );
}

export default function Profile() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { signOut, userId, user, isDemo } = useAppIdentity();
  const { status, entries, settings, stepTargets, updateSettings, clearEntries, refresh: refreshHydration } = useHydration();
  const family = useFamily();
  const stepTracking = useSteps();
  const duta = useDuta();
  const queryClient = useQueryClient();
  const tap = useHaptic();
  const toast = useToast();
  const [info, setInfo] = useState<Info>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [confirm, setConfirm] = useState<null | 'clear' | 'logout' | 'weather-location'>(null);
  const [familyUsernameDraft, setFamilyUsernameDraft] = useState('');
  const [reminderDraft, setReminderDraft] = useState<Settings['reminder']>(settings.reminder);
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [analyticsDisclosure, setAnalyticsDisclosure] = useState(false);
  const consentQueryKey = [...getGetAnalyticsConsentQueryKey(), userId ?? 'signed-out'];
  const analyticsConsent = useGetAnalyticsConsent({
    query: {
      queryKey: consentQueryKey,
      enabled: Boolean(!isDemo && userId),
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  });
  const grantAnalyticsConsent = useGrantAnalyticsConsent();
  const revokeAnalyticsConsent = useRevokeAnalyticsConsent();
  const analyticsBusy = analyticsConsent.isLoading || analyticsConsent.isFetching ||
    grantAnalyticsConsent.isPending || revokeAnalyticsConsent.isPending;
  const canEnableAnalytics = settings.age == null ? adultConfirmed : settings.age >= 18;
  const refreshPage = useCallback(async () => {
    const tasks: Promise<unknown>[] = [refreshHydration(), duta.refetch()];
    if (!isDemo && userId) tasks.push(analyticsConsent.refetch());
    await Promise.all(tasks);
  }, [refreshHydration, duta.refetch, isDemo, userId, analyticsConsent.refetch]);
  const { refreshing, onRefresh } = usePullToRefresh(refreshPage);

  const totalMl = useMemo(() => entries.reduce((s, e) => s + e.amountMl, 0), [entries]);
  const met = useMemo(() => daysTargetMet(entries, (t) => targetForDay({ settings, stepTargets }, t)), [entries, settings, stepTargets]);
  const best = useMemo(() => bestStreak(entries, (t) => targetForDay({ settings, stepTargets }, t)), [entries, settings, stepTargets]);
  const targetReference = akgWaterReference(settings.age, settings.gender);

  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;
  if (status !== 'ready' && status !== 'error') return <View style={[styles.root, { paddingTop: topPad }]}><LoadingScreen /></View>;

  const name = settings.displayName || user?.firstName || 'Teman';
  const save = async (patch: Partial<Settings>, msg: string) => {
    const ok = await updateSettings(patch);
    tap(ok ? 'success' : 'warning');
    toast.show(ok ? msg : 'Gagal menyimpan pengaturan', ok ? 'ok' : 'err');
    if (ok && patch.age != null && patch.age < 18 && analyticsConsent.data?.enabled) {
      revokeAnalyticsConsent.mutate(undefined, {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getGetAnalyticsConsentQueryKey() });
        },
        onError: () => toast.show('Gagal mencabut persetujuan analitik. Matikan lagi dari Privasi & data.', 'err'),
      });
    }
    return ok;
  };
  const setAnalyticsConsent = (enabled: boolean) => {
    if (isDemo) {
      toast.show('Analitik tidak dikirim pada mode demo.');
      return;
    }
    if (enabled) {
      if (!canEnableAnalytics) {
        toast.show('Konfirmasi usia 18 tahun ke atas untuk mengaktifkan analitik.', 'err');
        return;
      }
      grantAnalyticsConsent.mutate(
        { data: { noticeVersion: ANALYTICS_NOTICE_VERSION, adultAttested: true } },
        {
          onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: getGetAnalyticsConsentQueryKey() });
            toast.show('Berbagi analitik diaktifkan');
          },
          onError: () => toast.show('Persetujuan belum dapat disimpan. Coba lagi.', 'err'),
        },
      );
      return;
    }
    revokeAnalyticsConsent.mutate(undefined, {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: getGetAnalyticsConsentQueryKey() });
        toast.show('Persetujuan dicabut dan data analitik dihapus');
      },
      onError: () => toast.show('Persetujuan belum dapat dicabut. Coba lagi.', 'err'),
    });
  };
  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topPad }]}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        refreshControl={<PullToRefreshControl testID="refresh-profile" refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <StorageBanner />
        <T style={{ fontSize: 18, color: palette.gray }}>Profile</T>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <T w="medium" style={{ flex: 1, fontSize: 32, color: palette.blue }} numberOfLines={1}>{name}</T>
          <Press
            testID="profile-family-username"
            accessibilityLabel={family.dashboard?.username ? `Ubah username keluarga @${family.dashboard.username}` : 'Atur username keluarga'}
            onPress={() => {
              setFamilyUsernameDraft(family.dashboard?.username ?? '');
              setSheet('family-username');
            }}
            style={styles.chip}
          >
            <T w="medium" numberOfLines={1} style={{ maxWidth: 185, fontSize: 12, color: palette.blue }}>
              @{family.dashboard?.username ?? 'username'}
            </T>
          </Press>
        </View>
        <T style={{ fontSize: 13, color: palette.gray }}>Kebiasaan kecil, tubuh lebih sehat.</T>
        {user?.primaryEmailAddress?.emailAddress ? (
          <T w="light" style={{ fontSize: 12, color: palette.gray, marginTop: 2 }}>{user.primaryEmailAddress.emailAddress}</T>
        ) : null}

        <View style={styles.total}>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 13, color: palette.white }}>Total minum sepanjang waktu</T>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <T w="medium" style={{ fontSize: 42, color: palette.white }}>{(totalMl / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}</T>
              <T style={{ fontSize: 18, color: palette.white }}>liter</T>
            </View>
            <T w="light" style={{ fontSize: 12, color: palette.paleBlue }}>{entries.length} catatan - rekor {best} hari beruntun</T>
          </View>
        </View>

        <T w="medium" style={styles.h2}>Achievement</T>
        <AchievementBadges
          stats={{ totalMl, targetDays: met, bestStreak: best, recruits: duta.dashboard?.recruits ?? null, bestDailySteps: stepTracking.bestDailySteps }}
          isDemo={isDemo}
          onDetails={setInfo}
        />

        <T w="medium" style={styles.h2}>Pengaturan pengingat</T>
        <View style={styles.card}>
          <Row
            label="Jadwal pengingat"
            sub="Ditampilkan di aplikasi, bukan notifikasi"
            right={
              <SettingSwitch
                testID="reminder-switch"
                value={settings.reminder.enabled}
                onValueChange={(v) => void save({ reminder: { ...settings.reminder, enabled: v } }, v ? 'Jadwal pengingat aktif' : 'Jadwal pengingat nonaktif')}
              />
            }
          />
          <Divider />
          <Row
            testID="reminder-hours"
            icon={<Icon src={ICONS.clock} size={18} />}
            label="Jam pengingat"
            sub={`Setiap ${settings.reminder.intervalHours} jam`}
            value={`${pad(settings.reminder.startHour)}:00 – ${pad(settings.reminder.endHour)}:00`}
            onPress={() => { setReminderDraft(settings.reminder); setSheet('reminder'); }}
          />
          <Divider />
          <Row
            icon={<Icon src={ICONS.sound} w={18} h={14} />}
            label="Suara pengingat"
            right={<SoonTag />}
            onPress={() => setInfo({ title: 'Suara pengingat', message: 'Ohiya! belum mengirim notifikasi atau memutar suara pengingat. Untuk sekarang, jadwal berikutnya tampil di halaman Hari ini.' })}
          />
        </View>

        <T w="medium" style={styles.h2}>Target pencatatan harian</T>
        <View style={styles.goal}>
          <View style={{ flexDirection: 'row' }}>
            <T w="medium" style={{ flex: 1, fontSize: 13, color: palette.ink }}>Target harian</T>
            <Press testID="adjust-body" haptics="light" onPress={() => setSheet('body')}>
              <T w="medium" style={{ fontSize: 12, color: palette.blue }}>Profil tubuh</T>
            </Press>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 10 }}>
            <Press testID="target-minus" haptics="select" disabled={settings.dailyTargetMl <= TARGET_MIN} onPress={() => updateSettings({ dailyTargetMl: Math.max(TARGET_MIN, settings.dailyTargetMl - TARGET_STEP), targetMode: 'custom' })} style={[styles.stepBtn, { backgroundColor: palette.white }]}>
              <Icon src={ICONS.minus} size={18} />
            </Press>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 }}>
              <T w="medium" style={{ fontSize: 30, color: palette.blue }}>{fmtLiters(settings.dailyTargetMl)}</T>
              <T style={{ fontSize: 13, color: palette.gray }}>L / hari</T>
            </View>
            <Press testID="target-plus" haptics="select" disabled={settings.dailyTargetMl >= TARGET_MAX} onPress={() => updateSettings({ dailyTargetMl: Math.min(TARGET_MAX, settings.dailyTargetMl + TARGET_STEP), targetMode: 'custom' })} style={styles.stepBtn}>
              <Icon src={ICONS.plus} size={18} />
            </Press>
          </View>
          {!targetReference ? (
            <T style={{ fontSize: 11, lineHeight: 16, color: palette.gray }}>
              Lengkapi usia dan jenis kelamin pada Profil tubuh untuk menentukan nilai AKG.
            </T>
          ) : null}
          {targetReference && settings.targetMode === 'custom' ? (
            <Press testID="use-akg-target" haptics="light" onPress={() => void updateSettings({ dailyTargetMl: targetReference.ml, targetMode: 'akg' })}>
              <T w="medium" style={{ fontSize: 11, color: palette.blue }}>Gunakan acuan AKG</T>
            </Press>
          ) : null}
        </View>
        <View style={[styles.card, { marginTop: 12 }]}>
          <Row
            testID="body-profile"
            label="Profil tubuh"
            value={bodySummary(settings)}
            onPress={() => setSheet('body')}
          />
          <Divider />
          <Row label="Pilihan minuman" right={<SoonTag />} onPress={() => setInfo({ title: 'Pilihan minuman', message: 'Menambah jenis minuman sendiri belum tersedia. Saat ini Ohiya! mendukung Air Putih, Kopi, Teh, Susu, dan Soda.' })} />
          <Divider />
          <Row label="Gula" right={<SoonTag />} onPress={() => setInfo({ title: 'Pelacakan gula', message: 'Pelacakan gula belum tersedia. Ohiya! tidak menebak kandungan gula tanpa data yang kamu catat.' })} />
        </View>

        <T w="medium" style={styles.h2}>Widget</T>
        <View style={styles.card}>
          <Row label="Widget home screen" right={<SoonTag />} onPress={() => setInfo({ title: 'Widget home screen', message: 'Widget untuk layar utama ponsel belum tersedia di versi ini. Gunakan tab Hari ini untuk mencatat dengan cepat.' })} />
        </View>

        <T w="medium" style={styles.h2}>Umum</T>
        <View style={styles.card}>
          <Row label="Unit pengukuran" value="ml / L" />
          <Divider />
          <Row
            testID="week-start"
            label="Hari pertama"
            value={settings.weekStart === 1 ? 'Senin' : 'Minggu'}
            onPress={() => save({ weekStart: settings.weekStart === 1 ? 0 : 1 }, `Minggu dimulai hari ${settings.weekStart === 1 ? 'Minggu' : 'Senin'}`)}
          />
          <Divider />
          <Row label="Format waktu" value="24 jam" />
          <Divider />
          <Row
            label="Getaran umpan balik"
            right={<SettingSwitch value={settings.haptics} onValueChange={(v) => void save({ haptics: v }, v ? 'Getaran aktif' : 'Getaran mati')} />}
          />
          <Divider />
          <Row
            testID="background-steps-toggle"
            label="Hitung langkah di background"
            sub={Platform.OS === 'android'
              ? stepTracking.backgroundError ?? 'Notifikasi permanen tampil. Paksa berhenti menghentikan hitungan sampai Ohiya dibuka lagi.'
              : Platform.OS === 'ios'
                ? 'Jumlah langkah diperbarui dari sensor saat Ohiya dibuka.'
                : 'Penghitungan di background tersedia pada aplikasi Android.'}
            right={Platform.OS === 'android' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {stepTracking.status === 'blocked' || stepTracking.notificationPermissionBlocked ? (
                  <Press testID="background-steps-open-settings" onPress={stepTracking.openSettings}>
                    <T w="medium" style={{ color: palette.blue, fontSize: 11 }}>Pengaturan</T>
                  </Press>
                ) : null}
                <SettingSwitch
                  testID="background-steps-switch"
                  value={stepTracking.backgroundEnabled}
                  disabled={stepTracking.backgroundBusy}
                  onValueChange={(enabled) => {
                    void (enabled ? stepTracking.enableBackground() : stepTracking.disableBackground()).then((ok) => {
                      toast.show(ok
                        ? enabled ? 'Hitung langkah di background aktif' : 'Hitung langkah di background dimatikan'
                        : 'Periksa izin aktivitas dan notifikasi untuk mengubah hitung langkah.', ok ? 'ok' : 'err');
                    });
                  }}
                />
              </View>
            ) : null}
          />
        </View>

        <T w="medium" style={styles.h2}>Privasi & data</T>
        <View style={[styles.card, { marginTop: 12 }]}>
          <Row
            testID="analytics-consent"
            label="Analitik"
            sub={analyticsConsent.isError
              ? 'Status persetujuan tidak dapat dimuat.'
              : analyticsConsent.data?.enabled && analyticsConsent.data.noticeVersion !== ANALYTICS_NOTICE_VERSION
                ? 'Kebijakan berubah; matikan lalu aktifkan kembali untuk menyetujui versi terbaru.'
                : undefined}
            right={
              <SettingSwitch
                testID="analytics-consent-toggle"
                value={analyticsConsent.data?.enabled === true}
                disabled={isDemo || analyticsBusy || analyticsConsent.isError || (!analyticsConsent.data?.enabled && !canEnableAnalytics)}
                onValueChange={(enabled) => enabled ? setAnalyticsDisclosure(true) : setAnalyticsConsent(false)}
              />
            }
          />
          {analyticsConsent.data?.enabled && analyticsConsent.data.noticeVersion !== ANALYTICS_NOTICE_VERSION ? (
            <Row
              testID="analytics-consent-refresh"
              label="Setujui kebijakan terbaru"
              sub="Aktifkan kembali analitik setelah membaca ringkasan privasi."
              onPress={() => setAnalyticsDisclosure(true)}
            />
          ) : null}
          {!isDemo && settings.age == null ? (
            <Row
              testID="analytics-adult-attestation"
              label="Saya berusia 18 tahun ke atas"
              sub="Konfirmasi ini diperlukan untuk ikut berbagi analitik."
              right={<SettingSwitch value={adultConfirmed} onValueChange={setAdultConfirmed} disabled={analyticsBusy} />}
            />
          ) : !isDemo && settings.age != null && settings.age < 18 ? (
            <View style={styles.analyticsNotice}>
              <T style={styles.rowSub}>Analitik tidak tersedia untuk pengguna di bawah 18 tahun. Usia tidak dikirim ke server.</T>
            </View>
          ) : null}
          <Divider />
          <Row testID="privacy-policy" label="Kebijakan Privasi" onPress={() => router.push('/privacy')} />
          <Divider />
          <Row
            testID="remove-weather-history-location"
            label="Hapus lokasi cuaca tersimpan"
            sub="Menghapus titik perkiraan dari perangkat."
            onPress={() => setConfirm('weather-location')}
          />
          <Divider />
          <Row testID="contact-us" label="Hubungi kami" onPress={() => setInfo({ title: 'Hubungi kami', message: 'Alamat email dukungan Ohiya! belum disiapkan.' })} />
          <Divider />
          <Row
            testID="rate-app"
            label="Berikan kami rating"
            onPress={async () => {
              try {
                if (!(await StoreReview.hasAction())) {
                  toast.show('Rating tersedia saat Ohiya! dirilis di toko aplikasi.', 'err');
                  return;
                }
                await StoreReview.requestReview();
              } catch {
                toast.show('Rating belum dapat dibuka. Coba lagi nanti.', 'err');
              }
            }}
          />
          <Divider />
          <Row testID="replay-onboarding" label="Lihat pengenalan lagi" onPress={() => router.push({ pathname: '/onboarding', params: { replay: '1' } })} />
          <Divider />
          <Press testID="clear-data" haptics="light" scaleTo={0.98} onPress={() => setConfirm('clear')}>
            <View style={styles.row}><T w="medium" style={[styles.rowLabel, { color: palette.danger }]}>Hapus semua catatan saya</T></View>
          </Press>
        </View>

        <GhostButton label="Keluar" tone="danger" onPress={() => setConfirm('logout')} style={{ marginTop: 20, paddingVertical: 14 }} />
        <T style={{ textAlign: 'center', fontSize: 12, color: palette.gray, marginTop: 18 }}>Dibuat untuk kebiasaan baikmu.</T>
        <T style={{ textAlign: 'center', fontSize: 12, color: palette.gray }}>V 1.0.0</T>
      </ScrollView>

      <Sheet visible={sheet === 'family-username'} onClose={() => setSheet(null)} title="Username keluarga" keyboardAware>
        <T style={styles.hint}>Gunakan username ini agar keluarga dapat menemukanmu. Username terlihat saat ada permintaan atau koneksi keluarga.</T>
        <View style={[styles.input, { flexDirection: 'row', alignItems: 'center', marginTop: 14 }]}>
          <T style={{ color: palette.slate, fontSize: 16 }}>@</T>
          <TextInput
            testID="family-username-input"
            value={familyUsernameDraft}
            onChangeText={(value) => setFamilyUsernameDraft(value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24))}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            returnKeyType="done"
            placeholder="username"
            placeholderTextColor="#b5b5b5"
            style={{ flex: 1, paddingHorizontal: 8, fontFamily: fonts.regular, fontSize: 16, color: palette.navy, outlineStyle: 'solid', outlineWidth: 0, outlineColor: 'transparent' }}
          />
        </View>
        <T style={styles.hint}>3–24 karakter: huruf kecil, angka, atau garis bawah.</T>
        <PrimaryButton
          testID="family-username-save"
          label={family.busy ? 'Menyimpan...' : 'Simpan username'}
          disabled={!isValidUsername(normalizeUsername(familyUsernameDraft)) || family.busy}
          onPress={async () => {
            const username = normalizeUsername(familyUsernameDraft);
            const error = await family.act({ action: 'set_profile', username });
            if (error) {
              toast.show(error, 'err');
              return;
            }
            toast.show('Username keluarga tersimpan', 'ok');
            setSheet(null);
          }}
          style={{ marginTop: 16 }}
        />
      </Sheet>

      <BodyProfileSheet visible={sheet === 'body'} settings={settings} onClose={() => setSheet(null)} onSave={(patch) => save(patch, 'Profil tubuh disimpan')} />

      <Sheet visible={sheet === 'reminder'} onClose={() => setSheet(null)} title="Jam pengingat">
        <View style={{ gap: 14 }}>
          <View style={styles.sheetRow}><T style={styles.rowLabel}>Setiap</T><Stepper value={reminderDraft.intervalHours} min={1} max={6} suffix=" jam" onChange={(v) => setReminderDraft({ ...reminderDraft, intervalHours: v })} /></View>
          <View style={styles.sheetRow}><T style={styles.rowLabel}>Mulai</T><Stepper value={reminderDraft.startHour} min={0} max={reminderDraft.endHour - 1} suffix=":00" onChange={(v) => setReminderDraft({ ...reminderDraft, startHour: v })} /></View>
          <View style={styles.sheetRow}><T style={styles.rowLabel}>Selesai</T><Stepper value={reminderDraft.endHour} min={reminderDraft.startHour + 1} max={23} suffix=":00" onChange={(v) => setReminderDraft({ ...reminderDraft, endHour: v })} /></View>
        </View>
        <T style={[styles.hint, { marginTop: 12 }]}>Jadwal ditampilkan di halaman Hari ini. Ohiya! belum mengirim notifikasi ke ponsel.</T>
        <PrimaryButton
          label="Simpan jadwal"
          onPress={async () => { if (await save({ reminder: { ...reminderDraft, enabled: true } }, 'Jadwal pengingat disimpan')) setSheet(null); }}
          style={{ marginTop: 16 }}
        />
      </Sheet>

      <Dialog visible={!!info} title={info?.title ?? ''} message={info?.message ?? ''} onConfirm={() => setInfo(null)} />
      <Dialog
        visible={analyticsDisclosure}
        title="Bagikan ringkasan analitik?"
        message="Jika kamu setuju, Ohiya! mengirim ringkasan harian setelah izin: total dan target ml, jumlah minum, proporsi jenis minuman, distribusi jam dan rata-rata jeda dalam hari yang sama (WIB), gender, rentang umur, kota dari cuaca jika tersedia, tingkat aktivitas, serta rutinitas olahraga. Tidak termasuk catatan rinci, jam persis, gula, berat badan, atau koordinat GPS. Dashboard admin hanya menampilkan gabungan. Data disimpan 180 hari; mencabut izin menghapus analitik terkait. Hanya untuk usia 18 tahun ke atas."
        confirmLabel="Setuju dan aktifkan"
        cancelLabel="Batal"
        onCancel={() => setAnalyticsDisclosure(false)}
        onConfirm={() => { setAnalyticsDisclosure(false); setAnalyticsConsent(true); }}
      />
      <Dialog
        visible={confirm === 'clear'}
        title="Hapus semua catatan?"
        message={`${entries.length} catatan minum milik akun ini akan dihapus permanen dari perangkat. Pengaturan tetap disimpan. Tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus semua"
        cancelLabel="Batal"
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          const ok = await clearEntries();
          toast.show(ok ? 'Semua catatan dihapus' : 'Gagal menghapus catatan', ok ? 'ok' : 'err');
        }}
      />
      <Dialog
        visible={confirm === 'weather-location'}
        title="Hapus lokasi cuaca tersimpan?"
        message="Titik lokasi perkiraan di perangkat akan dihapus. Cuaca historis tidak akan dimuat lagi sampai lokasi digunakan kembali."
        confirmLabel="Hapus lokasi"
        cancelLabel="Batal"
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          try {
            if (userId) await AsyncStorage.removeItem(weatherLocationKeyFor(userId));
            toast.show('Lokasi cuaca dihapus', 'ok');
          } catch {
            toast.show('Gagal menghapus lokasi cuaca', 'err');
          }
        }}
      />
      <Dialog
        visible={confirm === 'logout'}
        title="Keluar dari Ohiya!?"
        message="Catatanmu tetap tersimpan di perangkat ini dan muncul lagi saat kamu masuk dengan akun yang sama."
        confirmLabel="Keluar"
        cancelLabel="Batal"
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          try {
            await signOut();
            router.replace('/login');
          } catch {
            toast.show('Gagal keluar. Coba lagi.', 'err');
          }
        }}
      />
      <Toast msg={toast.msg} bottom={24} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  chip: { backgroundColor: palette.mist, borderRadius: 20, padding: 10 },
  total: { marginTop: 20, backgroundColor: palette.blue, borderRadius: 15, padding: 20, flexDirection: 'row', alignItems: 'center' },
  h2: { fontSize: 18, color: palette.ink, marginTop: 24, marginBottom: 12 },
  card: { borderWidth: 1, borderColor: palette.line, borderRadius: 15, overflow: 'hidden' },
  switchShell: { width: 54, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: palette.white, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.lineSoft, shadowColor: palette.navy, shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  analyticsNotice: { paddingHorizontal: 16, paddingBottom: 12 },
  rowLabel: { fontSize: 13, color: palette.ink },
  rowSub: { fontSize: 11, color: palette.gray, marginTop: 2 },
  rowVal: { fontSize: 12, color: palette.gray },
  divider: { height: 1, backgroundColor: palette.line },
  soon: { flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: palette.mist, borderRadius: 6, padding: 5 },
  goal: { backgroundColor: palette.mist, borderWidth: 1, borderColor: palette.mistBorder, borderRadius: 15, padding: 16 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: palette.blue, alignItems: 'center', justifyContent: 'center' },
  fieldLabel: { fontSize: 13, color: palette.gray, marginBottom: 8 },
  input: { height: 52, borderWidth: 1, borderColor: '#adadad', borderRadius: 50, paddingHorizontal: 18, fontFamily: fonts.regular, fontSize: 16, color: palette.navy },
  hint: { fontSize: 12, color: palette.gray, marginTop: 6, lineHeight: 17 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
