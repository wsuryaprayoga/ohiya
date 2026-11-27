import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { fonts, palette } from '@/constants/colors';
import { Icon, ICONS, Press, T } from '@/components/ui';

export type Option<V> = { value: V; label: string };

export function Dropdown<V extends string | number>({
  label, value, options, onChange, placeholder = 'Pilih', testID,
}: { label: string; value: V | null; options: Option<V>[]; onChange: (v: V) => void; placeholder?: string; testID?: string }) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ marginTop: 14 }}>
      <T style={st.label}>{label}</T>
      <Press testID={testID} accessibilityLabel={label} haptics="select" scaleTo={0.98} onPress={() => setOpen((o) => !o)} style={[st.field, open && { borderColor: palette.blue }]} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <T style={[st.text, !current && { color: '#b5b5b5' }]}>{current ? current.label : placeholder}</T>
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}><Icon src={ICONS.chevron} size={14} /></View>
      </Press>
      {open ? (
        <View style={st.list}>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 220 }}>
            {options.map((o) => {
              const on = o.value === value;
              return (
                <Press key={String(o.value)} testID={testID ? `${testID}-${o.value}` : undefined} haptics="select" scaleTo={0.99} onPress={() => { onChange(o.value); setOpen(false); }} style={[st.opt, on && { backgroundColor: palette.mist }]}>
                  <T w={on ? 'medium' : 'regular'} style={{ fontSize: 15, color: on ? palette.blue : palette.navy }}>{o.label}</T>
                </Press>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 13, color: palette.gray, marginBottom: 8 },
  field: { height: 52, borderWidth: 1, borderColor: '#adadad', borderRadius: 50, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  text: { fontFamily: fonts.regular, fontSize: 16, color: palette.navy },
  list: { marginTop: 6, borderWidth: 1, borderColor: palette.mistBorder, borderRadius: 18, overflow: 'hidden', backgroundColor: palette.white },
  opt: { paddingHorizontal: 18, paddingVertical: 12 },
});
