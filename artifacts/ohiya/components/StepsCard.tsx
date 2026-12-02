import React, { useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { palette } from '@/constants/colors';
import { useSteps } from '@/context/StepsContext';
import { walkingContext } from '@/lib/hydration-knowledge';
import { Dialog, Press, T } from './ui';

/** The single step control, beside location; recommendations do not need a second card. */
export function StepsCompact({ onToast }: { onToast: (msg: string, ok: boolean) => void }) {
  const st = useSteps();
  const steps = st.steps ?? 0;
  const context = walkingContext(st.steps);
  const [alertOpen, setAlertOpen] = useState(false);
  const [backgroundPromptOpen, setBackgroundPromptOpen] = useState(false);
  const [backgroundInfoOpen, setBackgroundInfoOpen] = useState(false);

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
    : () => setAlertOpen(true);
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
        message={`${context.title} (${context.band} langkah).\n${context.message}\n\nLangkah dihitung di perangkat saat Ohiya berada di background. Notifikasi permanen tetap tampil. Paksa berhenti menghentikan layanan sampai Ohiya dibuka lagi.`}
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
        visible={alertOpen}
        title={context.title}
        message={`${context.message}\n\nKelompok langkah adalah aturan tampilan aktivitas, bukan klasifikasi medis. Data sensor tetap di perangkat; tanpa sensor aktif, jumlah langkah tidak diketahui.`}
        confirmLabel="Mengerti"
        cancelLabel="Tutup"
        onConfirm={() => setAlertOpen(false)}
        onCancel={() => setAlertOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  compact: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, maxWidth: '100%' },
  label: { fontSize: 12, color: palette.black, flexShrink: 1 },
  count: { fontSize: 21, color: palette.black },
});
