import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { palette } from '@/constants/colors';
import { useSteps } from '@/context/StepsContext';
import { useHydration } from '@/context/HydrationContext';
import { dismissDecision, pendingRecommendation, STEP_RULE } from '@/lib/activity';
import { Dialog, Press, T } from './ui';

/** Compact footprint control shown directly below the location button. */
export function StepsCompact() {
  const st = useSteps();
  const short = st.status === 'active' ? null
    : st.status === 'checking' ? 'Memeriksa...'
    : st.status === 'unsupported' ? 'Langkah tidak tersedia'
    : st.status === 'blocked' ? 'Izin langkah mati'
    : st.status === 'error' ? 'Sensor error'
    : 'Hitung langkah';
  const onPress = st.status === 'undetermined' || st.status === 'denied' ? () => void st.enable()
    : st.status === 'blocked' ? st.openSettings
    : st.status === 'error' ? st.retry : undefined;
  return (
    <Press testID="steps-compact" disabled={!onPress} onPress={onPress} style={styles.compact}
      accessibilityLabel={st.status === 'active' ? `${st.steps ?? 0} langkah hari ini` : short ?? 'Langkah'}>
      <MaterialCommunityIcons name="shoe-print" size={17} color={palette.blue} />
      <T style={[styles.cityLike, onPress && { color: palette.blue }]} numberOfLines={2}>
        {st.status === 'active' ? `${(st.steps ?? 0).toLocaleString('id-ID')} langkah` : short}
      </T>
    </Press>
  );
}

/** Status details and recommendation, shown under the weather block. */
export function StepsCard({ onToast }: { onToast: (msg: string, ok: boolean) => void }) {
  const st = useSteps();
  const { settings, stepTargets, decideStepTarget, status } = useHydration();
  const decision = stepTargets[st.day];
  const steps = st.steps ?? 0;
  const pending = st.steps != null && status === 'ready' ? pendingRecommendation(steps, settings.dailyTargetMl, decision) : 0;
  const [alertOpen, setAlertOpen] = useState(false);
  const alerted = useRef<string | null>(null);

  // Pop the explanation once per day and tier; the inline card stays until decided.
  useEffect(() => {
    if (!pending) return;
    const key = `${st.day}:${pending}`;
    if (alerted.current === key) return;
    alerted.current = key;
    setAlertOpen(true);
  }, [pending, st.day]);

  const base = decision?.status === 'accepted' ? decision.baseMl : settings.dailyTargetMl;
  const decide = async (accepted: boolean) => {
    setAlertOpen(false);
    const ok = await decideStepTarget(st.day, accepted
      ? { status: 'accepted', bonusMl: pending, baseMl: base, steps, decidedAt: Date.now() }
      : dismissDecision(decision, settings.dailyTargetMl, steps, Date.now()));
    onToast(ok ? (accepted ? `Target hari ini jadi ${(base + pending).toLocaleString('id-ID')} ml` : 'Rekomendasi diabaikan untuk hari ini') : 'Gagal menyimpan', ok);
  };

  const label = (() => {
    switch (st.status) {
      case 'checking': return 'Memeriksa sensor langkah...';
      case 'unsupported': return Platform.OS === 'web' ? 'Penghitung langkah tersedia di aplikasi ponsel.' : 'Perangkat ini tidak punya sensor langkah.';
      case 'undetermined': return 'Izinkan akses aktivitas fisik untuk menghitung langkah.';
      case 'denied': return 'Izin aktivitas ditolak. Langkah tidak dihitung.';
      case 'blocked': return 'Izin aktivitas dimatikan. Aktifkan lewat Pengaturan.';
      case 'error': return 'Sensor langkah tidak merespons.';
      default: return st.foregroundOnly ? 'Dihitung saat Ohiya! terbuka' : 'Hari ini dari sensor gerak';
    }
  })();

  if (st.status === 'unsupported' && Platform.OS === 'web') return null;

  return (
    <View style={styles.root} testID="steps-card">
      <View style={styles.row}>
        <View style={styles.icon}><MaterialCommunityIcons name="shoe-print" size={18} color={palette.blue} /></View>
        <View style={{ flex: 1 }}>
          {st.status === 'active' ? (
            <T w="medium" style={styles.count}>{st.steps == null ? '...' : steps.toLocaleString('id-ID')} <T style={styles.unit}>langkah</T></T>
          ) : null}
          <T style={styles.hint}>{label}</T>
        </View>
        {st.status === 'undetermined' || st.status === 'denied' ? (
          <Press testID="steps-enable" onPress={() => void st.enable()} style={styles.pill}><T w="medium" style={styles.pillText}>Izinkan</T></Press>
        ) : st.status === 'blocked' ? (
          <Press testID="steps-settings" onPress={st.openSettings} style={styles.pill}><T w="medium" style={styles.pillText}>Pengaturan</T></Press>
        ) : st.status === 'error' ? (
          <Press testID="steps-retry" onPress={st.retry} style={styles.pill}><T w="medium" style={styles.pillText}>Coba lagi</T></Press>
        ) : null}
      </View>
      {pending > 0 ? (
        <View style={styles.rec}>
          <T style={styles.recText}>Kamu aktif hari ini. Pertimbangkan tambah <T w="medium" style={{ color: palette.blueDeep }}>{pending} ml</T> ke target.</T>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <Press testID="steps-accept" onPress={() => void decide(true)} style={styles.pill}><T w="medium" style={styles.pillText}>Terapkan</T></Press>
            <Press testID="steps-dismiss" onPress={() => void decide(false)} style={[styles.pill, styles.ghost]}><T w="medium" style={[styles.pillText, { color: palette.blue }]}>Abaikan</T></Press>
            <Press onPress={() => setAlertOpen(true)} style={[styles.pill, styles.ghost]}><T style={[styles.pillText, { color: palette.slate }]}>Kenapa?</T></Press>
          </View>
        </View>
      ) : decision?.status === 'accepted' ? (
        <T style={[styles.hint, { marginTop: 6 }]}>Target hari ini {(decision.baseMl + decision.bonusMl).toLocaleString('id-ID')} ml (dasar {decision.baseMl.toLocaleString('id-ID')} + langkah {decision.bonusMl} ml).</T>
      ) : null}
      <Dialog
        visible={alertOpen && pending > 0}
        title="Tambahan minum dari langkah"
        message={`Hari ini tercatat ${steps.toLocaleString('id-ID')} langkah. Aturan Ohiya!: +${STEP_RULE.mlPerBlock} ml untuk tiap ${STEP_RULE.perSteps.toLocaleString('id-ID')} langkah, maksimal +${STEP_RULE.maxBonusMl} ml per hari dan target tidak lebih dari 5.000 ml. Saran: +${pending} ml hanya untuk hari ini. Target dasar ${settings.dailyTargetMl.toLocaleString('id-ID')} ml tidak diubah. Ini estimasi umum, bukan nasihat medis.`}
        confirmLabel={`Terapkan +${pending} ml`}
        cancelLabel="Abaikan"
        onConfirm={() => void decide(true)}
        onCancel={() => void decide(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  compact: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, maxWidth: '100%' },
  cityLike: { fontSize: 12, color: palette.gray, flexShrink: 1 },
  root: { marginTop: 6, backgroundColor: palette.mist, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: palette.mistBorder },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center' },
  count: { fontSize: 18, color: palette.navy },
  unit: { fontSize: 12, color: palette.gray },
  hint: { fontSize: 12, color: palette.gray, lineHeight: 16 },
  pill: { backgroundColor: palette.blue, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  ghost: { backgroundColor: palette.white, borderWidth: 1, borderColor: palette.mistBorder },
  pillText: { fontSize: 12, color: palette.white },
  rec: { marginTop: 10, borderTopWidth: 1, borderTopColor: palette.mistBorder, paddingTop: 10 },
  recText: { fontSize: 13, color: palette.ink, lineHeight: 18 },
});
