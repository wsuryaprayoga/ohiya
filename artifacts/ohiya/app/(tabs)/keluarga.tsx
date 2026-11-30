import React, { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSearchFamilyUser, type FamilyConnection } from '@workspace/api-client-react';
import { fonts, palette } from '@/constants/colors';
import { useAppIdentity } from '@/context/AppIdentityContext';
import { apiMessage, useFamily } from '@/context/FamilyContext';
import { dateKey, HARI_PENDEK } from '@/lib/hydration';
import { canSeeProgress, DEMO_DIRECTORY, FDay, isValidUsername, normalizeUsername, weekSummary } from '@/lib/family';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Dialog, Press, PrimaryButton, Skeleton, T, Toast, useToast } from '@/components/ui';

const ago = (iso: string | null) => {
  if (!iso) return 'belum pernah';
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} menit lalu`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} jam lalu` : `${Math.round(h / 24)} hari lalu`;
};

type Confirm = { kind: 'remind' | 'disconnect' | 'reject' | 'cancel'; c: FamilyConnection } | { kind: 'stop-sharing' } | null;

export default function Keluarga() {
  const insets = useSafeAreaInsets();
  const { userId } = useAppIdentity();
  const fam = useFamily();
  const toast = useToast();
  const [usernameDraft, setUsernameDraft] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [demoResult, setDemoResult] = useState<string | null | undefined>(undefined);
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentAck, setConsentAck] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;
  const d = fam.dashboard;
  const today = dateKey(Date.now());

  const search = useSearchFamilyUser({ username: submitted || 'xxx' }, {
    query: { queryKey: ['family', userId, 'search', submitted], enabled: Boolean(!fam.isDemo && submitted), retry: false, staleTime: 60_000 },
  });
  const found = fam.isDemo ? demoResult : search.data?.username;

  const run = async (input: Parameters<typeof fam.act>[0], okMsg: string) => {
    const err = await fam.act(input);
    toast.show(err ?? okMsg, err ? 'err' : 'ok');
    return !err;
  };

  const submitSearch = () => {
    const u = normalizeUsername(searchDraft);
    if (!isValidUsername(u)) { toast.show('Username 3-24 karakter: huruf kecil, angka, garis bawah', 'err'); return; }
    if (fam.isDemo) setDemoResult(DEMO_DIRECTORY.includes(u) ? u : null);
    setSubmitted(u);
  };

  const incoming = d?.connections.filter((c) => c.status === 'pending' && c.direction === 'incoming') ?? [];
  const outgoing = d?.connections.filter((c) => c.status === 'pending' && c.direction === 'outgoing') ?? [];
  const accepted = d?.connections.filter((c) => c.status === 'accepted') ?? [];
  const unread = d?.reminders.filter((r) => !r.read) ?? [];
  const existing = found ? d?.connections.find((c) => c.username === found) : undefined;

  return (
    <View style={styles.root}>
      <KeyboardAwareScrollViewCompat contentContainerStyle={[styles.content, { paddingTop: topPad }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <T w="medium" style={styles.h1}>Keluarga</T>
        <T style={styles.lead}>Saling lihat progres minum harian dan kirim pengingat. Catatan rinci tetap di ponselmu.</T>

        {fam.isDemo ? (
          <View style={styles.notice}>
            <Feather name="info" size={15} color={palette.blueDeep} />
            <T style={styles.noticeText}>Mode demo: anggota dan permintaan di bawah adalah data contoh lokal. Tidak ada pencarian akun nyata atau pengiriman ke server.</T>
          </View>
        ) : null}

        {fam.isStale ? (
          <View style={[styles.notice, { backgroundColor: palette.dangerSoft, borderColor: palette.danger }]}>
            <Feather name="wifi-off" size={15} color={palette.danger} />
            <T style={[styles.noticeText, { color: palette.danger }]}>Sedang offline. Data di bawah dari {fam.updatedAt ? ago(new Date(fam.updatedAt).toISOString()) : 'sebelumnya'} dan mungkin bukan progres terkini.</T>
            <Press onPress={fam.refetch}><T w="medium" style={{ color: palette.danger, fontSize: 12 }}>Muat ulang</T></Press>
          </View>
        ) : null}

        {fam.isLoading ? (
          <View style={{ gap: 12 }}><Skeleton style={{ height: 110 }} /><Skeleton style={{ height: 160 }} /></View>
        ) : fam.error || !d ? (
          <View style={styles.errorCard}>
            <T style={{ color: palette.danger, fontSize: 14 }}>{fam.error ?? 'Keluarga belum tersedia.'}</T>
            <Press testID="family-retry" onPress={fam.refetch} style={[styles.pill, { backgroundColor: palette.danger, marginTop: 12 }]}><T w="medium" style={styles.pillText}>Coba lagi</T></Press>
          </View>
        ) : !d.username ? (
          <View style={styles.card}>
            <T w="medium" style={styles.h2}>Buat username</T>
            <T style={styles.body}>Username unik ini satu-satunya yang terlihat oleh koneksimu. Email dan profil tubuh tidak dibagikan.</T>
            <View style={styles.inputRow}>
              <T style={styles.at}>@</T>
              <TextInput testID="family-username" value={usernameDraft} onChangeText={(v) => setUsernameDraft(v.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24))} autoCapitalize="none" autoCorrect={false} placeholder="contoh: satria_01" placeholderTextColor="#a9b4bf" style={styles.input} />
            </View>
            <T style={styles.small}>3-24 karakter: huruf kecil, angka, garis bawah.</T>
            <PrimaryButton testID="family-username-save" label={fam.busy ? 'Menyimpan...' : 'Simpan username'} disabled={!isValidUsername(usernameDraft) || fam.busy} onPress={() => void run({ action: 'set_profile', username: usernameDraft }, 'Username tersimpan')} style={{ marginTop: 14 }} />
          </View>
        ) : (
          <>
            <View style={styles.meCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={styles.avatar}><T w="medium" style={{ color: palette.white, fontSize: 16 }}>{d.username.slice(0, 2).toUpperCase()}</T></View>
                <View style={{ flex: 1 }}>
                  <T w="medium" style={{ fontSize: 17, color: palette.navy }}>@{d.username}</T>
                  <T style={styles.small}>{d.sharingEnabled ? 'Berbagi ringkasan aktif' : 'Berbagi ringkasan mati'}</T>
                </View>
                <Press testID="family-sharing-toggle" accessibilityRole="switch" accessibilityState={{ checked: d.sharingEnabled }} onPress={() => (d.sharingEnabled ? setConfirm({ kind: 'stop-sharing' }) : setConsentOpen(true))} style={[styles.toggle, d.sharingEnabled && styles.toggleOn]}>
                  <View style={[styles.knob, d.sharingEnabled && { transform: [{ translateX: 20 }] }]} />
                </Press>
              </View>
              <SyncLine />
              <MiniWeek days={fam.myDays} today={today} label="Ringkasan milikmu (14 hari terakhir yang dibagikan)" />
            </View>

            {unread.length > 0 || d.reminders.length > 0 ? (
              <View style={styles.card}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Feather name="bell" size={16} color={palette.blue} />
                  <T w="medium" style={[styles.h2, { flex: 1, marginLeft: 8 }]}>Pengingat masuk {unread.length ? `(${unread.length})` : ''}</T>
                  {unread.length ? <Press testID="family-read" onPress={() => void run({ action: 'read_reminders' }, 'Ditandai sudah dibaca')}><T style={{ color: palette.blue, fontSize: 12 }}>Tandai dibaca</T></Press> : null}
                </View>
                {d.reminders.slice(0, 5).map((r) => (
                  <T key={r.id} style={[styles.body, !r.read && { color: palette.navy }]}>@{r.username} mengingatkanmu minum · {ago(r.createdAt)}</T>
                ))}
              </View>
            ) : null}

            {incoming.length ? (
              <View style={styles.card}>
                <T w="medium" style={styles.h2}>Permintaan masuk</T>
                {incoming.map((c) => (
                  <View key={c.id} style={styles.reqRow}>
                    <T style={{ flex: 1, fontSize: 15, color: palette.ink }}>@{c.username}</T>
                    <Press testID={`family-accept-${c.username}`} disabled={fam.busy} onPress={() => void run({ action: 'accept', connectionId: c.id }, `Terhubung dengan @${c.username}`)} style={styles.pill}><T w="medium" style={styles.pillText}>Terima</T></Press>
                    <Press testID={`family-reject-${c.username}`} disabled={fam.busy} onPress={() => setConfirm({ kind: 'reject', c })} style={[styles.pill, styles.ghost]}><T w="medium" style={[styles.pillText, { color: palette.slate }]}>Tolak</T></Press>
                  </View>
                ))}
              </View>
            ) : null}

            <T w="medium" style={[styles.h2, { marginTop: 22 }]}>Terhubung ({accepted.length})</T>
            {accepted.length === 0 ? (
              <View style={styles.empty}>
                <Feather name="users" size={26} color={palette.trackFill} />
                <T style={[styles.body, { textAlign: 'center' }]}>Belum ada koneksi. Tambahkan anggota keluarga atau teman dengan username persis mereka.</T>
              </View>
            ) : accepted.map((c) => (
              <View key={c.id} style={styles.card} testID={`family-member-${c.username}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={[styles.avatar, { backgroundColor: palette.blueBright }]}><T w="medium" style={{ color: palette.white }}>{c.username.slice(0, 2).toUpperCase()}</T></View>
                  <View style={{ flex: 1 }}>
                    <T w="medium" style={{ fontSize: 16, color: palette.navy }}>@{c.username}</T>
                    <T style={styles.small}>Sinkron {ago(c.syncedAt)}</T>
                  </View>
                  <Press testID={`family-remind-${c.username}`} accessibilityLabel={`Ingatkan ${c.username}`} onPress={() => setConfirm({ kind: 'remind', c })} style={styles.iconBtn}><Feather name="bell" size={16} color={palette.blue} /></Press>
                  <Press testID={`family-disconnect-${c.username}`} accessibilityLabel={`Putuskan ${c.username}`} onPress={() => setConfirm({ kind: 'disconnect', c })} style={[styles.iconBtn, { backgroundColor: palette.dangerSoft }]}><Feather name="user-x" size={16} color={palette.danger} /></Press>
                </View>
                {canSeeProgress(d, c) && c.days.length ? (
                  <MiniWeek days={c.days} today={today} stale={fam.isStale} />
                ) : (
                  <T style={[styles.body, { marginTop: 10 }]}>
                    {!d.sharingEnabled ? 'Aktifkan berbagi ringkasan agar kalian bisa saling melihat progres.' : !c.sharingEnabled ? `Menunggu @${c.username} mengaktifkan berbagi.` : 'Belum ada ringkasan yang disinkronkan.'}
                  </T>
                )}
              </View>
            ))}

            <View style={styles.card}>
              <T w="medium" style={styles.h2}>Tambah koneksi</T>
              <T style={styles.body}>Cari dengan username yang persis sama. {fam.isDemo ? `Contoh: ${DEMO_DIRECTORY.join(', ')}.` : ''}</T>
              <View style={styles.inputRow}>
                <T style={styles.at}>@</T>
                <TextInput testID="family-search" value={searchDraft} onChangeText={(v) => setSearchDraft(v.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24))} autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={submitSearch} placeholder="username" placeholderTextColor="#a9b4bf" style={styles.input} />
                <Press testID="family-search-submit" onPress={submitSearch} style={styles.pill}><T w="medium" style={styles.pillText}>Cari</T></Press>
              </View>
              {submitted ? (
                !fam.isDemo && search.isFetching ? <T style={styles.small}>Mencari...</T>
                : !fam.isDemo && search.isError ? <T style={[styles.small, { color: palette.danger }]}>{apiMessage(search.error, 'Pencarian gagal. Coba lagi.')}</T>
                : found ? (
                  <View style={styles.reqRow}>
                    <T style={{ flex: 1, fontSize: 15, color: palette.ink }}>@{found}</T>
                    {found === d.username ? <T style={styles.small}>Ini akunmu</T>
                    : existing ? <T style={styles.small}>{existing.status === 'accepted' ? 'Sudah terhubung' : 'Permintaan tertunda'}</T>
                    : <Press testID="family-request" disabled={fam.busy} onPress={async () => { if (await run({ action: 'request', username: found }, `Permintaan dikirim ke @${found}`)) { setSubmitted(''); setSearchDraft(''); } }} style={styles.pill}><T w="medium" style={styles.pillText}>Kirim permintaan</T></Press>}
                  </View>
                ) : <T style={styles.small}>Username @{submitted} tidak ditemukan.</T>
              ) : null}
              {outgoing.map((c) => (
                <View key={c.id} style={styles.reqRow}>
                  <T style={{ flex: 1, fontSize: 14, color: palette.gray }}>@{c.username} · menunggu jawaban</T>
                  <Press testID={`family-cancel-${c.username}`} onPress={() => setConfirm({ kind: 'cancel', c })} style={[styles.pill, styles.ghost]}><T w="medium" style={[styles.pillText, { color: palette.slate }]}>Batalkan</T></Press>
                </View>
              ))}
            </View>
          </>
        )}
      </KeyboardAwareScrollViewCompat>

      <Dialog
        visible={consentOpen}
        title="Berbagi ringkasan progres"
        message={`Yang dikirim ke server: tanggal, total ml per hari, dan target harian untuk ${d?.retentionDays ?? 14} hari terakhir. Hanya terlihat oleh koneksi yang sudah disetujui dan juga berbagi. Tidak dikirim: jenis minuman, gula, jam minum, lokasi, langkah, profil tubuh, email. Mematikan berbagi langsung mencabut akses.${consentAck ? '\n\nPersetujuan dicentang.' : ''}`}
        confirmLabel={consentAck ? 'Setuju dan aktifkan' : 'Saya setuju'}
        cancelLabel="Batal"
        onCancel={() => { setConsentOpen(false); setConsentAck(false); }}
        onConfirm={async () => {
          if (!consentAck) { setConsentAck(true); return; }
          setConsentOpen(false); setConsentAck(false);
          await run({ action: 'set_sharing', enabled: true, consentAcknowledged: true }, 'Berbagi ringkasan aktif');
        }}
      />
      <Dialog
        visible={!!confirm}
        title={confirm?.kind === 'remind' ? 'Kirim pengingat?' : confirm?.kind === 'disconnect' ? 'Putuskan koneksi?' : confirm?.kind === 'reject' ? 'Tolak permintaan?' : confirm?.kind === 'cancel' ? 'Batalkan permintaan?' : 'Berhenti berbagi?'}
        message={
          !confirm ? '' : confirm.kind === 'remind' ? `@${confirm.c.username} akan melihat pengingat minum di aplikasi. Maksimal 1 kali per jam untuk tiap orang.${fam.isDemo ? ' (simulasi lokal)' : ''}`
          : confirm.kind === 'disconnect' ? `Kalian tidak akan bisa saling melihat progres lagi. Ringkasan yang sudah dibagikan dihapus jika tidak ada koneksi lain.`
          : confirm.kind === 'reject' ? `Permintaan dari @${confirm.c.username} akan dihapus.`
          : confirm.kind === 'cancel' ? `Permintaan ke @${confirm.c.username} dibatalkan.`
          : 'Koneksi tidak bisa lagi melihat progresmu dan ringkasan di server dibersihkan.'
        }
        confirmLabel={confirm?.kind === 'remind' ? 'Kirim' : 'Ya, lanjut'}
        cancelLabel="Batal"
        destructive={confirm?.kind !== 'remind'}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const c = confirm;
          setConfirm(null);
          if (!c) return;
          if (c.kind === 'stop-sharing') await run({ action: 'set_sharing', enabled: false }, 'Berbagi dimatikan');
          else if (c.kind === 'remind') await run({ action: 'remind', connectionId: c.c.id }, `Pengingat terkirim ke @${c.c.username}`);
          else await run({ action: c.kind, connectionId: c.c.id }, c.kind === 'disconnect' ? 'Koneksi diputus' : c.kind === 'reject' ? 'Permintaan ditolak' : 'Permintaan dibatalkan');
        }}
      />
      <Toast msg={toast.msg} bottom={24} />
    </View>
  );
}

function SyncLine() {
  const { sync, retrySync, isDemo } = useFamily();
  const text = isDemo ? 'Simulasi lokal, tidak dikirim ke server'
    : sync.state === 'off' ? 'Belum menyinkronkan: perlu berbagi aktif dan minimal satu koneksi disetujui'
    : sync.state === 'syncing' || sync.state === 'waiting' ? 'Menyinkronkan ringkasan...'
    : sync.state === 'ok' ? `Ringkasan tersinkron ${sync.at ? ago(new Date(sync.at).toISOString()) : ''}`
    : sync.message ?? 'Sinkronisasi gagal';
  const bad = sync.state === 'error' || sync.state === 'revoked';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
      <Feather name={bad ? 'alert-circle' : 'refresh-cw'} size={12} color={bad ? palette.danger : palette.slate} />
      <T style={[styles.small, { flex: 1, marginTop: 0 }, bad && { color: palette.danger }]}>{text}</T>
      {bad ? <Press testID="family-sync-retry" onPress={retrySync}><T w="medium" style={{ fontSize: 12, color: palette.blue }}>Coba lagi</T></Press> : null}
    </View>
  );
}

function MiniWeek({ days, today, label, stale }: { days: FDay[]; today: string; label?: string; stale?: boolean }) {
  const w = weekSummary(days, today);
  const todayDay = days.find((x) => x.date === today);
  const pct = todayDay ? Math.round((todayDay.totalMl / todayDay.targetMl) * 100) : null;
  return (
    <View style={{ marginTop: 12 }}>
      {label ? <T style={[styles.small, { marginBottom: 6 }]}>{label}</T> : null}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <T w="medium" style={{ fontSize: 20, color: palette.navy }}>{todayDay ? `${todayDay.totalMl.toLocaleString('id-ID')} ml` : '-'}</T>
        <T style={styles.small}>{todayDay ? `hari ini · ${pct}% dari ${todayDay.targetMl.toLocaleString('id-ID')} ml` : 'belum ada data hari ini'}{stale ? ' (data lama)' : ''}</T>
      </View>
      <View style={styles.bars}>
        {w.days.map((x) => {
          const r = Math.min(1, x.totalMl / x.targetMl);
          const dt = new Date(`${x.date}T12:00:00`);
          return (
            <View key={x.date} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <View style={styles.barTrack}><View style={[styles.barFill, { height: `${Math.max(r * 100, x.totalMl ? 6 : 0)}%` }, r >= 1 && { backgroundColor: palette.blue }]} /></View>
              <T style={{ fontSize: 10, color: x.date === today ? palette.blueDeep : palette.slate }}>{HARI_PENDEK[dt.getDay()]}</T>
            </View>
          );
        })}
      </View>
      <T style={styles.small}>7 hari: {w.met} hari capai target · rata-rata {w.avg.toLocaleString('id-ID')} ml</T>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  h1: { fontSize: 28, color: palette.navy },
  lead: { fontSize: 13, color: palette.gray, marginTop: 4, marginBottom: 14, lineHeight: 18 },
  h2: { fontSize: 17, color: palette.ink },
  body: { fontSize: 13, color: palette.gray, lineHeight: 18, marginTop: 6 },
  small: { fontSize: 11.5, color: palette.slate, marginTop: 4 },
  notice: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: palette.mist, borderWidth: 1, borderColor: palette.mistBorder, borderRadius: 16, padding: 12, marginBottom: 12 },
  noticeText: { flex: 1, fontSize: 12, color: palette.blueDeep, lineHeight: 17 },
  errorCard: { backgroundColor: palette.dangerSoft, borderRadius: 18, padding: 18, alignItems: 'flex-start' },
  card: { marginTop: 12, borderWidth: 1, borderColor: palette.line, borderRadius: 18, padding: 16, backgroundColor: palette.white },
  meCard: { backgroundColor: palette.mist, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: palette.mistBorder },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: palette.blue, alignItems: 'center', justifyContent: 'center' },
  toggle: { width: 48, height: 28, borderRadius: 14, backgroundColor: palette.lockedDeep, padding: 3 },
  toggleOn: { backgroundColor: palette.blue },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: palette.white },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, borderWidth: 1, borderColor: palette.mistBorder, borderRadius: 24, paddingLeft: 14, paddingRight: 4, height: 48 },
  at: { fontSize: 16, color: palette.slate },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 16, color: palette.navy, outlineStyle: 'none' } as object,
  pill: { backgroundColor: palette.blue, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  ghost: { backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line },
  pillText: { fontSize: 13, color: palette.white },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: 6, padding: 20, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: palette.mistBorder, marginTop: 10 },
  bars: { flexDirection: 'row', gap: 6, height: 70, marginTop: 10, marginBottom: 4 },
  barTrack: { flex: 1, width: 14, borderRadius: 7, backgroundColor: palette.track, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 7, backgroundColor: palette.trackFill },
});
