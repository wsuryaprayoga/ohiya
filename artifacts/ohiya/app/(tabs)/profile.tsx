import React, { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useAuth, useUser } from '@clerk/expo';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, palette } from '@/constants/colors';
import { useHydration } from '@/context/HydrationContext';
import {
  ActivityLevel, bestStreak, daysTargetMet, fmtLiters, pad, Settings, suggestedTarget, TARGET_MAX, TARGET_MIN, TARGET_STEP,
} from '@/lib/hydration';
import {
  Dialog, GhostButton, Icon, ICONS, LoadingScreen, Press, PrimaryButton, Sheet, StorageBanner, T, Toast, useHaptic, useToast,
} from '@/components/ui';

type Info = { title: string; message: string } | null;
type SheetKind = null | 'name' | 'body' | 'reminder';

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
  const { signOut } = useAuth();
  const { user } = useUser();
  const { status, entries, settings, updateSettings, clearEntries } = useHydration();
  const tap = useHaptic();
  const toast = useToast();
  const [info, setInfo] = useState<Info>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [confirm, setConfirm] = useState<null | 'clear' | 'logout'>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [weightDraft, setWeightDraft] = useState('');
  const [activityDraft, setActivityDraft] = useState<ActivityLevel>('sedang');
  const [reminderDraft, setReminderDraft] = useState<Settings['reminder']>(settings.reminder);

  const totalMl = useMemo(() => entries.reduce((s, e) => s + e.amountMl, 0), [entries]);
  const met = useMemo(() => daysTargetMet(entries, settings.dailyTargetMl), [entries, settings.dailyTargetMl]);
  const best = useMemo(() => bestStreak(entries, settings.dailyTargetMl), [entries, settings.dailyTargetMl]);

  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;
  if (status !== 'ready' && status !== 'error') return <View style={[styles.root, { paddingTop: topPad }]}><LoadingScreen /></View>;

  const name = settings.displayName || user?.firstName || 'Teman';
  const save = async (patch: Partial<Settings>, msg: string) => {
    const ok = await updateSettings(patch);
    tap(ok ? 'success' : 'warning');
    toast.show(ok ? msg : 'Gagal menyimpan pengaturan', ok ? 'ok' : 'err');
    return ok;
  };
  const suggestion = suggestedTarget(settings.weightKg, settings.activity);
  const weightNum = Number(weightDraft.replace(',', '.'));
  const weightInvalid = weightDraft !== '' && (!Number.isFinite(weightNum) || weightNum < 25 || weightNum > 250);
  const draftSuggestion = !weightInvalid && weightDraft ? suggestedTarget(weightNum, activityDraft) : null;
  const trimmedName = nameDraft.trim();

  const badges = [
    { title: 'Teguk pertama', got: totalMl >= 1000, sub: totalMl >= 1000 ? '1 liter tercatat' : `${fmtLiters(totalMl)} / 1 liter`, icon: <Icon src={ICONS.dropWhiteBig} w={26} h={34} /> },
    { title: 'Makin terhidrasi', got: met >= 1, sub: met >= 1 ? 'Target 1 hari' : 'Capai target 1 hari', icon: <Icon src={ICONS.glass} w={26} h={35} /> },
    { title: '3 minggu', got: best >= 21, sub: best >= 21 ? '21 hari beruntun' : `Belum diraih (${best}/21)`, icon: <Image source={require('@/assets/photos/badge-3w.png')} style={{ width: 64, height: 59, opacity: best >= 21 ? 1 : 0.45 }} /> },
  ];

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: topPad }]} contentInsetAdjustmentBehavior="automatic" showsVerticalScrollIndicator={false}>
        <StorageBanner />
        <T style={{ fontSize: 18, color: palette.gray }}>Profile</T>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <T w="medium" style={{ flex: 1, fontSize: 32, color: palette.blue }} numberOfLines={1}>{name}</T>
          <Press testID="edit-profile" onPress={() => { setNameDraft(settings.displayName || user?.firstName || ''); setSheet('name'); }} style={styles.chip}>
            <T w="medium" style={{ fontSize: 12, color: palette.blue }}>Edit profil</T>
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
          <Icon src={require('@/assets/figma/profile-imgVector.svg')} w={38} h={45} />
        </View>

        <T w="medium" style={styles.h2}>Achievement</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {badges.map((b) => (
            <View key={b.title} style={[styles.badge, !b.got && { backgroundColor: palette.locked }]}>
              <View style={[styles.badgeCircle, !b.got && { backgroundColor: palette.lockedDeep }]}>{b.icon}</View>
              <T w="medium" style={{ fontSize: 11, color: b.got ? palette.ink : palette.lockedInk }}>{b.title}</T>
              <T style={{ fontSize: 10, color: b.got ? palette.gray : palette.lockedInk, textAlign: 'center' }}>{b.sub}</T>
            </View>
          ))}
        </View>

        <T w="medium" style={styles.h2}>Pengaturan pengingat</T>
        <View style={styles.card}>
          <Row
            label="Jadwal pengingat"
            sub="Ditampilkan di aplikasi, bukan notifikasi"
            right={
              <Switch
                testID="reminder-switch"
                value={settings.reminder.enabled}
                onValueChange={(v) => void save({ reminder: { ...settings.reminder, enabled: v } }, v ? 'Jadwal pengingat aktif' : 'Jadwal pengingat nonaktif')}
                trackColor={{ true: palette.blue, false: palette.line }}
                thumbColor={palette.white}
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

        <T w="medium" style={styles.h2}>Goal harian</T>
        <View style={styles.goal}>
          <View style={{ flexDirection: 'row' }}>
            <T w="medium" style={{ flex: 1, fontSize: 13, color: palette.ink }}>Target harian</T>
            <Press testID="adjust-body" haptics="light" onPress={() => { setWeightDraft(settings.weightKg ? String(settings.weightKg) : ''); setActivityDraft(settings.activity); setSheet('body'); }}>
              <T w="medium" style={{ fontSize: 12, color: palette.blue }}>Sesuaikan</T>
            </Press>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 10 }}>
            <Press testID="target-minus" haptics="select" disabled={settings.dailyTargetMl <= TARGET_MIN} onPress={() => updateSettings({ dailyTargetMl: Math.max(TARGET_MIN, settings.dailyTargetMl - TARGET_STEP) })} style={[styles.stepBtn, { backgroundColor: palette.white }]}>
              <Icon src={ICONS.minus} size={18} />
            </Press>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 6 }}>
              <T w="medium" style={{ fontSize: 30, color: palette.blue }}>{fmtLiters(settings.dailyTargetMl)}</T>
              <T style={{ fontSize: 13, color: palette.gray }}>L / hari</T>
            </View>
            <Press testID="target-plus" haptics="select" disabled={settings.dailyTargetMl >= TARGET_MAX} onPress={() => updateSettings({ dailyTargetMl: Math.min(TARGET_MAX, settings.dailyTargetMl + TARGET_STEP) })} style={styles.stepBtn}>
              <Icon src={ICONS.plus} size={18} />
            </Press>
          </View>
          <T style={{ fontSize: 11, color: palette.gray }}>
            {suggestion
              ? suggestion === settings.dailyTargetMl
                ? 'Disesuaikan dengan profil tubuhmu.'
                : `Saran dari profil tubuhmu: ${fmtLiters(suggestion)} L. Batas ${fmtLiters(TARGET_MIN)} - ${fmtLiters(TARGET_MAX)} L.`
              : `Isi profil tubuh untuk saran target. Batas ${fmtLiters(TARGET_MIN)} - ${fmtLiters(TARGET_MAX)} L.`}
          </T>
        </View>
        <View style={[styles.card, { marginTop: 12 }]}>
          <Row
            testID="body-profile"
            label="Profil tubuh"
            value={settings.weightKg ? `${settings.weightKg} kg - ${settings.activity}` : 'Belum diisi'}
            onPress={() => { setWeightDraft(settings.weightKg ? String(settings.weightKg) : ''); setActivityDraft(settings.activity); setSheet('body'); }}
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
            right={<Switch value={settings.haptics} onValueChange={(v) => void save({ haptics: v }, v ? 'Getaran aktif' : 'Getaran mati')} trackColor={{ true: palette.blue, false: palette.line }} thumbColor={palette.white} />}
          />
        </View>

        <T w="medium" style={styles.h2}>Privasi & data</T>
        <View style={[styles.goal, { gap: 6 }]}>
          <T style={{ fontSize: 13, color: palette.ink, lineHeight: 19 }}>
            Catatan minum dan pengaturanmu disimpan hanya di perangkat ini, terpisah untuk setiap akun Google. Tidak ada data hidrasi yang dikirim ke server. Menghapus aplikasi juga menghapus catatan.
          </T>
        </View>
        <View style={[styles.card, { marginTop: 12 }]}>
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

      <Sheet visible={sheet === 'name'} onClose={() => setSheet(null)} title="Edit profil">
        <T style={styles.fieldLabel}>Nama panggilan</T>
        <TextInput testID="name-input" value={nameDraft} onChangeText={(v) => setNameDraft(v.slice(0, 24))} placeholder="Nama kamu" placeholderTextColor="#b5b5b5" style={styles.input} autoFocus />
        <T style={styles.hint}>Disimpan di perangkat ini saja. {nameDraft.length}/24</T>
        <PrimaryButton
          label="Simpan"
          disabled={!trimmedName}
          onPress={async () => { if (await save({ displayName: trimmedName }, 'Nama diperbarui')) setSheet(null); }}
          style={{ marginTop: 16 }}
        />
      </Sheet>

      <Sheet visible={sheet === 'body'} onClose={() => setSheet(null)} title="Profil tubuh">
        <T style={styles.fieldLabel}>Berat badan (kg)</T>
        <TextInput testID="weight-input" value={weightDraft} onChangeText={(v) => setWeightDraft(v.replace(/[^0-9.,]/g, '').slice(0, 5))} keyboardType="decimal-pad" placeholder="Contoh: 60" placeholderTextColor="#b5b5b5" style={[styles.input, weightInvalid && { borderColor: palette.danger }]} />
        {weightInvalid ? <T style={[styles.hint, { color: palette.danger }]}>Masukkan 25 - 250 kg.</T> : null}
        <T style={[styles.fieldLabel, { marginTop: 14 }]}>Tingkat aktivitas</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['ringan', 'sedang', 'aktif'] as ActivityLevel[]).map((a) => (
            <Press key={a} haptics="select" onPress={() => setActivityDraft(a)} style={[styles.opt, activityDraft === a && styles.optOn]}>
              <T w="medium" style={{ color: activityDraft === a ? palette.white : palette.navy, fontSize: 14, textTransform: 'capitalize' }}>{a}</T>
            </Press>
          ))}
        </View>
        <T style={[styles.hint, { marginTop: 12 }]}>
          {draftSuggestion ? `Saran target: ${fmtLiters(draftSuggestion)} L / hari (perkiraan umum 33 ml per kg ditambah aktivitas, bukan saran medis).` : 'Isi berat badan untuk melihat saran target.'}
        </T>
        <PrimaryButton
          label={draftSuggestion ? 'Simpan & pakai saran' : 'Simpan'}
          disabled={weightInvalid}
          onPress={async () => {
            const w = weightDraft ? Math.round(weightNum * 10) / 10 : null;
            const patch: Partial<Settings> = { weightKg: w, activity: activityDraft };
            if (draftSuggestion) patch.dailyTargetMl = draftSuggestion;
            if (await save(patch, 'Profil tubuh disimpan')) setSheet(null);
          }}
          style={{ marginTop: 16 }}
        />
      </Sheet>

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
  badge: { flex: 1, backgroundColor: palette.mist, borderRadius: 15, padding: 10, alignItems: 'center', gap: 6 },
  badgeCircle: { width: 70, height: 70, borderRadius: 35, backgroundColor: palette.blue, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  card: { borderWidth: 1, borderColor: palette.line, borderRadius: 15, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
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
  opt: { flex: 1, height: 44, borderRadius: 22, backgroundColor: palette.chip, alignItems: 'center', justifyContent: 'center' },
  optOn: { backgroundColor: palette.blue },
  sheetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
