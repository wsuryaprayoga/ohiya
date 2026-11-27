import React, { useState } from 'react';
import { Platform, Share, StyleSheet, TextInput, View } from 'react-native';
import { useUser } from '@clerk/expo';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, palette } from '@/constants/colors';
import { useHydration } from '@/context/HydrationContext';
import { useDuta } from '@/context/DutaContext';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { DutaChart, monthLabel } from '@/components/DutaChart';
import { DutaCrown } from '@/components/DutaCrown';
import { GhostButton, Press, PrimaryButton, Skeleton, T, Toast, useToast } from '@/components/ui';

const rp = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;
function fmtDate(iso: string | null) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

export default function DutaScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useUser();
  const { settings } = useHydration();
  const duta = useDuta();
  const { dashboard: d, months, setMonths } = duta;
  const toast = useToast();
  const [joinOpen, setJoinOpen] = useState(false);
  const [sponsor, setSponsor] = useState('');
  const [consentActivity, setConsentActivity] = useState(false);
  const [consentSim, setConsentSim] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const name = settings.displayName || user?.fullName || user?.firstName || 'Teman';
  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;
  const m = d?.membership;
  const firstTime = !m?.joinedAt;
  const canEnroll = !!m && !m.active;

  const activate = async () => {
    setJoinError(null);
    try {
      await duta.simulate(firstTime ? sponsor : '');
      setJoinOpen(false);
      setConsentActivity(false);
      setConsentSim(false);
      setSponsor('');
      toast.show('Simulasi keanggotaan Duta aktif');
    } catch (e) {
      setJoinError(e instanceof Error ? e.message : 'Simulasi gagal. Coba lagi.');
    }
  };

  const share = async () => {
    if (!m?.active) return;
    const message = `Yuk biasakan minum cukup bersama Ohiya! Pakai kode Duta saya: ${m.referralCode}`;
    try {
      if (Platform.OS === 'web') {
        const nav = typeof navigator !== 'undefined' ? navigator : undefined;
        if (nav?.share) {
          await nav.share({ title: 'Kode Duta Ohiya!', text: message });
          toast.show('Kode berhasil dibagikan');
        } else if (nav?.clipboard) {
          await nav.clipboard.writeText(message);
          toast.show('Pesan dan kode disalin');
        } else {
          toast.show('Browser tidak mendukung bagikan. Salin kode secara manual.', 'err');
        }
        return;
      }
      const res = await Share.share({ message });
      if (res.action === Share.sharedAction) toast.show('Kode berhasil dibagikan');
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return; // user cancelled
      toast.show('Gagal membagikan kode. Coba lagi.', 'err');
    }
  };

  return (
    <View style={styles.root}>
      <KeyboardAwareScrollViewCompat
        contentContainerStyle={[styles.content, { paddingTop: topPad }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <T w="light" style={{ fontSize: 14, color: palette.gray }}>Program Duta</T>
        <T w="medium" style={styles.title} numberOfLines={2}>{name}</T>

        {duta.isLoading && !d ? (
          <View style={{ gap: 14, marginTop: 16 }}>
            <Skeleton style={{ height: 150, borderRadius: 22 }} />
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Skeleton style={{ flex: 1, height: 110 }} />
              <Skeleton style={{ flex: 1, height: 110 }} />
            </View>
            <Skeleton style={{ height: 240 }} />
          </View>
        ) : duta.error && !d ? (
          <View style={styles.errorCard}>
            <T w="medium" style={{ fontSize: 17, color: palette.danger }}>Data Duta belum bisa dimuat</T>
            <T style={{ fontSize: 13, color: palette.gray, marginTop: 6, lineHeight: 19 }}>{duta.error}</T>
            <Press testID="duta-retry" onPress={duta.refetch} style={[styles.pill, { backgroundColor: palette.danger, marginTop: 14 }]}>
              <T w="medium" style={{ color: palette.white }}>Coba lagi</T>
            </Press>
          </View>
        ) : d && m ? (
          <>
            {/* Status hero */}
            <LinearGradient colors={[palette.gradStart, palette.gradEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={styles.heroCrown}><DutaCrown on size={22} color={palette.blue} /></View>
                <View style={{ flex: 1 }}>
                  <T w="medium" style={{ color: palette.white, fontSize: 17 }}>
                    {m.active ? 'Premium simulasi aktif' : firstTime ? 'Belum jadi Duta' : 'Keanggotaan berakhir'}
                  </T>
                  <T w="light" style={{ color: palette.white, fontSize: 12, opacity: 0.9 }}>
                    {m.active ? `Aktif sampai ${fmtDate(m.activeUntil)}` : firstTime ? `Simulasi ${rp(m.monthlyFeeIdr)}/bulan` : `Berakhir ${fmtDate(m.activeUntil)}`}
                  </T>
                </View>
              </View>
              <View style={styles.heroDivider} />
              <T w="light" style={{ color: palette.white, fontSize: 12, opacity: 0.9 }}>Komisi simulasi</T>
              <T w="semibold" style={{ color: palette.white, fontSize: 32, marginTop: -2 }}>{rp(d.commissionIdr)}</T>
              <T w="light" style={{ color: palette.white, fontSize: 12, opacity: 0.9 }}>
                Langsung {rp(d.recruitCommissionIdr)} · Level 2 {rp(d.networkCommissionIdr)} · tidak bisa dicairkan
              </T>
            </LinearGradient>

            {canEnroll && !joinOpen ? (
              <PrimaryButton testID="duta-join" label={firstTime ? 'Jadi Duta' : 'Perpanjang simulasi'} onPress={() => setJoinOpen(true)} style={{ marginTop: 14 }} />
            ) : null}

            {joinOpen && canEnroll ? (
              <View style={styles.card}>
                <T w="medium" style={styles.h2}>{firstTime ? 'Aktifkan Duta' : 'Perpanjang Duta'}</T>
                <View style={styles.qrWrap}>
                  <Image source={require('@/assets/photos/duta-payment-demo.svg')} style={{ width: 150, height: 150 }} contentFit="contain" accessibilityLabel="QR dummy, bukan pembayaran" />
                  <View style={styles.warn}>
                    <T w="semibold" style={{ color: palette.danger, fontSize: 15 }}>QR DUMMY / JANGAN TRANSFER</T>
                    <T style={{ color: palette.danger, fontSize: 12, textAlign: 'center' }}>Bukan QRIS asli. Tidak ada uang yang ditagih.</T>
                  </View>
                  <T w="medium" style={{ fontSize: 18 }}>{rp(m.monthlyFeeIdr)} / bulan <T w="light" style={{ fontSize: 13, color: palette.gray }}>(simulasi)</T></T>
                </View>
                <T style={styles.body}>
                  Simulasi membuka keanggotaan Duta dan status premium selama satu bulan. Semua fitur hidrasi tetap gratis seperti biasa.
                </T>

                {firstTime ? (
                  <View style={{ marginTop: 14 }}>
                    <T w="medium" style={{ fontSize: 14 }}>Kode Duta pengajak (opsional)</T>
                    <TextInput
                      testID="duta-referral-input"
                      value={sponsor}
                      onChangeText={(v) => {
                        setSponsor(v.toUpperCase().replace(/\s/g, ''));
                        setJoinError(null);
                      }}
                      placeholder="Kosongkan bila tidak ada"
                      placeholderTextColor={palette.slate}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={20}
                      style={styles.input}
                    />
                    <T w="light" style={{ fontSize: 11, color: palette.slate, marginTop: 4 }}>Pengajak dikunci setelah pendaftaran pertama.</T>
                  </View>
                ) : null}

                <Check testID="duta-activity-consent" on={consentActivity} onToggle={() => setConsentActivity((v) => !v)}
                  text="Saya setuju Ohiya hanya menyimpan tanggal catatan minum terakhir saya, tanpa jenis, jumlah, atau detail minuman." />
                <Check testID="duta-simulation-consent" on={consentSim} onToggle={() => setConsentSim((v) => !v)}
                  text="Saya paham ini simulasi, bukan pembayaran sungguhan." />

                {joinError ? <T style={{ color: palette.danger, fontSize: 13, marginTop: 10 }}>{joinError}</T> : null}
                <PrimaryButton
                  testID="duta-activate"
                  label={duta.isSimulating ? 'Memproses...' : 'Aktifkan simulasi'}
                  disabled={!consentActivity || !consentSim || duta.isSimulating}
                  onPress={activate}
                  style={{ marginTop: 16 }}
                />
                <GhostButton label="Batal" onPress={() => { setJoinOpen(false); setJoinError(null); }} style={{ marginTop: 10 }} />
              </View>
            ) : null}

            {duta.activitySyncError ? (
              <View style={styles.syncErr}>
                <T style={{ flex: 1, color: palette.danger, fontSize: 13 }}>Tanggal aktivitas belum tersinkron.</T>
                <Press testID="duta-retry" onPress={duta.refetch} style={[styles.pill, { backgroundColor: palette.danger }]}>
                  <T w="medium" style={{ color: palette.white, fontSize: 13 }}>Coba lagi</T>
                </Press>
              </View>
            ) : null}

            {/* Referral */}
            <View style={styles.card}>
              <T w="light" style={{ fontSize: 13, color: palette.gray }}>Kode Duta kamu</T>
              <View style={{ gap: 10, marginTop: 4 }}>
                <T w="semibold" selectable adjustsFontSizeToFit minimumFontScale={0.7} style={styles.code} numberOfLines={1}>{m.referralCode}</T>
                <Press testID="duta-share" disabled={!m.active} onPress={share} style={[styles.pill, { alignSelf: 'flex-start' }]}>
                  <T w="medium" style={{ color: palette.white, fontSize: 14 }}>Bagikan</T>
                </Press>
              </View>
              {!m.active ? (
                <T w="light" style={{ fontSize: 12, color: palette.slate, marginTop: 6 }}>Kode bisa dibagikan saat keanggotaan aktif.</T>
              ) : null}
            </View>

            {/* Cohorts */}
            <View style={styles.statRow}>
              <Stat label="Rekrutan langsung" value={d.recruits} active={d.activeRecruits} pct={d.activeRecruitsPercent} color={palette.blue} />
              <Stat label="Jaringan level 2" value={d.network} active={d.activeNetwork} pct={d.activeNetworkPercent} color={palette.cyan} />
            </View>
            <T w="light" style={styles.note}>
              Aktif = mencatat minum dalam {d.activityWindowDays} hari terakhir (hari ini dan {d.activityWindowDays - 1} hari sebelumnya, WIB).
            </T>

            {/* Chart */}
            <View style={styles.card}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <T w="medium" style={styles.h2}>Pertumbuhan bulanan</T>
                <View style={styles.seg}>
                  {([3, 6, 12] as const).map((n) => (
                    <Press key={n} testID={`duta-range-${n}`} haptics="select" onPress={() => setMonths(n)}
                      accessibilityState={{ selected: months === n }} style={[styles.segItem, months === n && styles.segOn]}>
                      <T w="medium" style={{ fontSize: 12, color: months === n ? palette.white : palette.blue }}>{n} bln</T>
                    </Press>
                  ))}
                </View>
              </View>
              {d.chart.length ? (
                <>
                  <DutaChart data={d.chart} />
                  <T w="light" style={[styles.note, { marginTop: 6 }]}>
                    {monthLabel(d.chart[0].month, true)} - {monthLabel(d.chart[d.chart.length - 1].month, true)} · anggota baru per bulan
                  </T>
                </>
              ) : (
                <T style={styles.body}>Belum ada data bulanan.</T>
              )}
            </View>

            {/* Rules */}
            <View style={[styles.card, { backgroundColor: palette.mist, borderColor: palette.mistBorder }]}>
              <T w="medium" style={styles.h2}>Aturan komisi simulasi</T>
              <Rule a="Rekrutan langsung, bulan ke-1" b="Rp10.000" />
              <Rule a="Rekrutan langsung, bulan ke-2 s/d 12" b="Rp5.000/bln" />
              <Rule a="Level 2, bulan ke-1 s/d 6" b="Rp2.000/bln" />
              <Rule a="Level 3 dan seterusnya" b="Tidak ada" />
              <T w="light" style={[styles.note, { marginTop: 8 }]}>
                Dihitung per bulan berlangganan simulasi. Angka ini simulasi dan tidak dapat ditarik.
              </T>
            </View>
          </>
        ) : (
          <View style={styles.errorCard}>
            <T style={{ color: palette.gray }}>Belum ada data Duta.</T>
            <Press testID="duta-retry" onPress={duta.refetch} style={[styles.pill, { marginTop: 12 }]}>
              <T w="medium" style={{ color: palette.white }}>Muat ulang</T>
            </Press>
          </View>
        )}
      </KeyboardAwareScrollViewCompat>
      <Toast msg={toast.msg} bottom={24} />
    </View>
  );
}

function Stat({ label, value, active, pct, color }: { label: string; value: number; active: number; pct: number; color: string }) {
  const p = Math.max(0, Math.min(100, pct));
  return (
    <View style={styles.stat}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
        <T w="light" style={{ fontSize: 12, color: palette.gray, flex: 1 }} numberOfLines={1}>{label}</T>
      </View>
      <T w="semibold" style={{ fontSize: 30, color: palette.navy }}>{value.toLocaleString('id-ID')}</T>
      <View style={styles.track}><View style={{ width: `${p}%`, height: '100%', backgroundColor: color, borderRadius: 4 }} /></View>
      <T style={{ fontSize: 12, color: palette.slate, marginTop: 4 }}>
        {`${Math.round(p)}% aktif (${active}/${value})`}
      </T>
    </View>
  );
}

function Rule({ a, b }: { a: string; b: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 5 }}>
      <T style={{ fontSize: 13, color: palette.ink, flex: 1 }}>{a}</T>
      <T w="medium" style={{ fontSize: 13, color: palette.blueDeep }}>{b}</T>
    </View>
  );
}

function Check({ on, onToggle, text, testID }: { on: boolean; onToggle: () => void; text: string; testID: string }) {
  return (
    <Press testID={testID} haptics="select" scaleTo={0.99} onPress={onToggle} accessibilityRole="checkbox"
      accessibilityState={{ checked: on }} style={{ flexDirection: 'row', gap: 10, marginTop: 14, alignItems: 'flex-start' }}>
      <View style={[styles.box, on && { backgroundColor: palette.blue, borderColor: palette.blue }]}>
        {on ? <View style={styles.tick} /> : null}
      </View>
      <T style={{ flex: 1, fontSize: 13, color: palette.ink, lineHeight: 19 }}>{text}</T>
    </Press>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  title: { fontSize: 28, color: palette.navy, marginBottom: 14 },
  hero: { borderRadius: 22, padding: 18 },
  heroCrown: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center' },
  heroDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.3)', marginVertical: 14 },
  card: { marginTop: 14, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, borderRadius: 18, padding: 16 },
  errorCard: { marginTop: 16, backgroundColor: palette.dangerSoft, borderRadius: 18, padding: 18, alignItems: 'flex-start' },
  syncErr: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: palette.dangerSoft, borderRadius: 15, padding: 12 },
  h2: { fontSize: 17, color: palette.ink },
  body: { fontSize: 13, color: palette.gray, lineHeight: 19, marginTop: 10 },
  note: { fontSize: 11.5, color: palette.slate, marginTop: 8, lineHeight: 16 },
  qrWrap: { alignItems: 'center', gap: 10, marginTop: 12, backgroundColor: palette.mist, borderRadius: 16, padding: 14 },
  warn: { alignItems: 'center', backgroundColor: palette.dangerSoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: palette.danger },
  input: { marginTop: 6, height: 46, borderRadius: 13, borderWidth: 1, borderColor: palette.mistBorder, backgroundColor: palette.mist, paddingHorizontal: 14, fontFamily: fonts.medium, fontSize: 16, color: palette.navy, letterSpacing: 1 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: palette.trackFill, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  tick: { width: 10, height: 6, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: palette.white, transform: [{ rotate: '-45deg' }], marginTop: -2 },
  code: { fontSize: 22, letterSpacing: 1, color: palette.blueDeep },
  pill: { backgroundColor: palette.blue, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9 },
  statRow: { flexDirection: 'row', gap: 12, marginTop: 14 },
  stat: { flex: 1, minWidth: 0, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line, borderRadius: 18, padding: 14 },
  track: { height: 7, borderRadius: 4, backgroundColor: palette.track, overflow: 'hidden', marginTop: 6 },
  seg: { flexDirection: 'row', backgroundColor: palette.mist, borderRadius: 14, padding: 3 },
  segItem: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 11 },
  segOn: { backgroundColor: palette.blue },
});
