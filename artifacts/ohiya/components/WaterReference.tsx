import React from 'react';
import { View } from 'react-native';
import { palette } from '@/constants/colors';
import { akgWaterReference, HYDRATION_KNOWLEDGE } from '@/lib/hydration-knowledge';
import type { Settings } from '@/lib/hydration';
import { T } from './ui';

export function WaterReference({ age, gender }: Pick<Settings, 'age' | 'gender'>) {
  const reference = akgWaterReference(age, gender);
  return (
    <View testID="akg-water-reference" style={{ marginTop: 12, padding: 14, borderRadius: 12, backgroundColor: palette.mist, gap: 6 }}>
      <T w="medium" style={{ fontSize: 14, color: palette.navy }}>Acuan AKG air total</T>
      <T w="medium" style={{ fontSize: 18, color: palette.navy }}>
        {reference ? `${reference.ml.toLocaleString('id-ID')} ml / hari` : 'Lengkapi usia dan jenis kelamin'}
      </T>
      {reference ? <T style={{ fontSize: 12, color: palette.gray }}>Kelompok {reference.ageGroup}</T> : null}
      <T style={{ fontSize: 12, lineHeight: 17, color: palette.gray }}>{HYDRATION_KNOWLEDGE.note}</T>
      <T style={{ fontSize: 11, lineHeight: 16, color: palette.gray }}>
        Sumber: {HYDRATION_KNOWLEDGE.title} · ditinjau {HYDRATION_KNOWLEDGE.reviewedAt}. Acuan tidak diterapkan sebagai target minuman.
      </T>
      <T style={{ fontSize: 11, lineHeight: 16, color: palette.gray }}>{HYDRATION_KNOWLEDGE.safety}</T>
    </View>
  );
}
