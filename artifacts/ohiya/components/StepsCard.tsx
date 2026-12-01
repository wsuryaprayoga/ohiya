import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { palette } from '@/constants/colors';
import { useSteps } from '@/context/StepsContext';
import { useHydration } from '@/context/HydrationContext';
import { dismissDecision, pendingRecommendation, STEP_RULE } from '@/lib/activity';
import { Dialog, Press, T } from './ui';

/** The single step control, beside location; recommendations do not need a second card. */
export function StepsCompact({ onToast }: { onToast: (msg: string, ok: boolean) => void }) {
  const st = useSteps();
  const { settings, stepTargets, decideStepTarget, status } = useHydration();
  const decision = stepTargets[st.day];
  const steps = st.steps ?? 0;
  const pending = st.steps != null && status === 'ready' ? pendingRecommendation(steps, settings.dailyTargetMl, decision) : 0;
  const [alertOpen, setAlertOpen] = useState(false);
  const [backgroundPromptOpen, setBackgroundPromptOpen] = useState(false);
  const [backgroundInfoOpen, setBackgroundInfoOpen] = useState(false);
  const alerted = useRef<string | null>(null);
  useEffect(() => {
    if (!pending) return;
    const key = `${st.day}:${pending}`;
    if (alerted.current === key) return;
    alerted.current = key;
    setAlertOpen(true);
  }, [pending, st.day]);

  const short = st.status === 'checking' ? 'Memeriksa...'
    : st.status === 'unsupported' ? 'Langkah tidak tersedia'
    : st.status === 'blocked' ? 'Izin langkah mati'
    : st.notificationPermissionBlocked ? 'Izin notifikasi mati'
    : st.status === 'error' ? 'Sensor error' : 'Hitung langkah';
  const activate = () => {
    if (Platform.OS === 'android') setBackgroundPromptOpen(true);
    else void st.enable();
  };
  const onPress = st.status === 'undetermined' || st.status === 'denied' ? activate
    : st.status === 'blocked' ? st.openSettings
    : st.notificationPermissionBlocked ? st.openSettings
    : st.status === 'error' ? st.retry
    : st.status === 'active' && Platform.OS === 'android'
      ? () => st.backgroundEnabled ? setBackgroundInfoOpen(true) : setBackgroundPromptOpen(true)
    : pending > 0 ? () => setAlertOpen(true) : undefined;
  const base = decision?.status === 'accepted' ? decision.baseMl : settings.dailyTargetMl;
  const decide = async (accepted: boolean) => {
    setAlertOpen(false);
    const ok = await decideStepTarget(st.day, accepted
      ? { status: 'accepted', bonusMl: pending, baseMl: base, steps, decidedAt: Date.now() }
      : dismissDecision(decision, settings.dailyTargetMl, steps, Date.now()));
    onToast(ok ? (accepted ? `Target hari ini jadi ${(base + pending).toLocaleString('id-ID')} ml` : 'Rekomendasi diabaikan untuk hari ini') : 'Gagal menyimpan', ok);
  };
  return (
    <>
      <Press testID="steps-compact" onPress={onPress} style={styles.compact}
        accessibilityLabel={st.status === 'active' ? `${steps} langkah hari ini` : short}>
        <MaterialCommunityIcons name="shoe-print" size={17} color={palette.blue} />
        <T style={styles.label} numberOfLines={2}>
          {st.status === 'active'
            ? <><T w="medium" style={styles.count}>{steps.toLocaleString('id-ID')}</T> langkah</>
            : short}
        </T>
      </Press>
      <Dialog
        visible={backgroundPromptOpen}
        title="Hitung langkah saat Ohiya ditutup?"
        message="Dengan izin aktivitas dan notifikasi, Ohiya menghitung langkah saat disapu ke background. Notifikasi permanen akan tampil dan data tetap di perangkat. Paksa berhenti akan menghentikan layanan sampai Ohiya dibuka lagi."
        confirmLabel={st.backgroundBusy ? 'Mengaktifkan...' : 'Aktifkan'}
        cancelLabel="Nanti"
        onConfirm={() => {
          setBackgroundPromptOpen(false);
          void st.enableBackground().then((ok) => onToast(
            ok ? 'Hitung langkah di background aktif' : 'Periksa izin aktivitas dan notifikasi di Profil.',
            ok,
          ));
        }}
        onCancel={() => setBackgroundPromptOpen(false)}
      />
      <Dialog
        visible={backgroundInfoOpen && st.backgroundEnabled}
        title="Hitung langkah aktif"
        message="Langkah dihitung di perangkat saat Ohiya berada di background. Notifikasi permanen tetap tampil. Paksa berhenti menghentikan layanan sampai Ohiya dibuka lagi."
        confirmLabel="Matikan"
        cancelLabel="Tutup"
        destructive
        onConfirm={() => {
          setBackgroundInfoOpen(false);
          void st.disableBackground().then((ok) => onToast(
            ok ? 'Hitung langkah di background dimatikan' : 'Pengaturan langkah belum dapat diubah',
            ok,
          ));
        }}
        onCancel={() => setBackgroundInfoOpen(false)}
      />
      <Dialog
        visible={alertOpen && pending > 0}
        title="Tambahan minum dari langkah"
        message={`Hari ini tercatat ${steps.toLocaleString('id-ID')} langkah. Aturan Ohiya!: +${STEP_RULE.mlPerBlock} ml untuk tiap ${STEP_RULE.perSteps.toLocaleString('id-ID')} langkah, maksimal +${STEP_RULE.maxBonusMl} ml per hari dan target tidak lebih dari 5.000 ml. Saran: +${pending} ml hanya untuk hari ini. Target dasar ${settings.dailyTargetMl.toLocaleString('id-ID')} ml tidak diubah. Ini estimasi umum, bukan nasihat medis.`}
        confirmLabel={`Terapkan +${pending} ml`}
        cancelLabel="Abaikan"
        onConfirm={() => void decide(true)}
        onCancel={() => void decide(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  compact: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, maxWidth: '100%' },
  label: { fontSize: 12, color: palette.black, flexShrink: 1 },
  count: { fontSize: 21, color: palette.black },
});
