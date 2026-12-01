import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { palette } from '@/constants/colors';
import { HistoryView } from '@/components/HistoryView';
import { InsightsView } from '@/components/InsightsView';
import { Press, T } from '@/components/ui';

type Section = 'riwayat' | 'wawasan';

export default function Performa() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [section, setSection] = useState<Section>(params.tab === 'wawasan' ? 'wawasan' : 'riwayat');
  useEffect(() => {
    if (params.tab === 'wawasan' || params.tab === 'riwayat') setSection(params.tab);
  }, [params.tab]);

  const header = (
    <View style={{ marginBottom: 14 }}>
      <T w="medium" style={styles.h1}>Performa</T>
      <View style={styles.switch} accessibilityRole="tablist">
        {(['wawasan', 'riwayat'] as const).map((k) => (
          <Press key={k} testID={`performa-${k}`} haptics="select" accessibilityRole="tab" accessibilityState={{ selected: section === k }} onPress={() => setSection(k)} style={[styles.item, section === k && styles.on]}>
            <T w="medium" style={{ fontSize: 14, color: section === k ? palette.blueDeep : palette.slate }}>{k === 'riwayat' ? 'Riwayat' : 'Wawasan'}</T>
          </Press>
        ))}
      </View>
    </View>
  );
  return section === 'riwayat' ? <HistoryView header={header} /> : <InsightsView header={header} />;
}

const styles = StyleSheet.create({
  h1: { fontSize: 28, color: palette.navy, marginBottom: 12 },
  switch: { flexDirection: 'row', backgroundColor: palette.mist, borderRadius: 16, padding: 4, borderWidth: 1, borderColor: palette.mistBorder },
  item: { flex: 1, minHeight: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: palette.white, shadowColor: palette.navy, shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
});
