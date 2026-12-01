import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { fonts, palette } from '@/constants/colors';
import { useHydration } from '@/context/HydrationContext';
import { AMOUNT_MAX, AMOUNT_MIN, DRINKS, DrinkType, fmtTime, HydrationEntry, SUGARS, SugarLevel } from '@/lib/hydration';
import { DrinkIcon, haptic, Press, PrimaryButton, Sheet, T } from './ui';

export const PRESETS = [150, 200, 250];

export function LogSheet({
  visible, onClose, initialType = 'water', editing, onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  initialType?: DrinkType;
  editing?: HydrationEntry | null;
  onSaved: (ok: boolean, msg: string) => void;
}) {
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const showAmount = () => { if (preset === 'custom') scroll.current?.scrollToEnd({ animated: false }); };
  const { addEntry, updateEntry, status, settings } = useHydration();
  const [type, setType] = useState<DrinkType>(initialType);
  const [preset, setPreset] = useState<number | 'custom'>(250);
  const [custom, setCustom] = useState('');
  const [sugar, setSugar] = useState<SugarLevel | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editing) {
      setType(editing.drinkType);
      setSugar(editing.sugar ?? null);
      if (PRESETS.includes(editing.amountMl)) {
        setPreset(editing.amountMl);
        setCustom('');
      } else {
        setPreset('custom');
        setCustom(String(editing.amountMl));
      }
    } else {
      setType(initialType);
      setSugar(null);
      setPreset(250);
      setCustom('');
    }
  }, [visible, editing, initialType]);

  const customNum = Number(custom.replace(/[^0-9]/g, ''));
  const amount = preset === 'custom' ? customNum : preset;
  const invalid = preset === 'custom' && (!custom || !Number.isFinite(customNum) || customNum < AMOUNT_MIN || customNum > AMOUNT_MAX);
  const isWater = type === 'water';
  // New non-water entries need an explicit choice. Older records may stay unknown when edited.
  const sugarMissing = !isWater && sugar == null && !(editing && editing.drinkType !== 'water' && editing.sugar == null);

  const save = async () => {
    if (invalid || saving || sugarMissing) return;
    setSaving(true);
    const sugarValue = isWater ? undefined : sugar ?? undefined;
    const ok = editing
      ? await updateEntry(editing.id, { drinkType: type, amountMl: amount, sugar: sugarValue })
      : await addEntry({ drinkType: type, amountMl: amount, sugar: sugarValue });
    setSaving(false);
    haptic(ok ? 'success' : 'warning', settings.haptics);
    const label = DRINKS.find((d) => d.type === type)?.label ?? '';
    onSaved(ok, ok ? (editing ? 'Catatan diperbarui' : `${amount} ml ${label} tercatat`) : 'Gagal menyimpan. Coba lagi.');
    if (ok) onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} keyboardAware title={editing ? 'Ubah Catatan' : 'Catat Hidrasi'}>
      <ScrollView ref={scroll} style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 10 }}
        onLayout={showAmount} onContentSizeChange={showAmount}
        keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {editing ? <T style={styles.hint}>Dicatat pukul {fmtTime(editing.timestamp)}</T> : null}
        <T style={styles.label}>Jenis minuman</T>
        <View style={styles.drinkRow}>
          {DRINKS.map((d) => {
            const on = d.type === type;
            return (
              <Press key={d.type} testID={`sheet-drink-${d.type}`} haptics="select" onPress={() => setType(d.type)} style={styles.drinkItem}>
                <View style={[styles.drinkBox, on && styles.drinkBoxOn]}>
                  <DrinkIcon type={d.type} size={30} />
                </View>
                <T w={on ? 'medium' : 'light'} style={[styles.drinkLabel, on && { color: palette.blue }]}>{d.label}</T>
              </Press>
            );
          })}
        </View>
        {!isWater ? (
          <View style={{ marginBottom: 12 }}>
            <T style={styles.label}>Kadar gula</T>
            <View style={styles.amountRow}>
              {SUGARS.map((g) => {
                const on = sugar === g.level;
                return (
                  <Press key={g.level} testID={`sugar-${g.level}`} haptics="select" accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setSugar(g.level)} style={[styles.sugar, on && styles.amountOn]}>
                    <T w="medium" numberOfLines={1} style={{ fontSize: 13, color: on ? palette.white : palette.navy }}>{g.label}</T>
                  </Press>
                );
              })}
            </View>
            {sugar == null ? (
              <T style={styles.hint}>
                {editing && editing.drinkType !== 'water' && editing.sugar == null
                  ? 'Catatan lama ini belum punya info gula. Biarkan kosong jika tidak tahu.'
                  : 'Pilih kadar gula untuk minuman ini.'}
              </T>
            ) : null}
          </View>
        ) : null}
        <T style={styles.label}>Takaran</T>
        <View style={styles.amountRow}>
          {PRESETS.map((p) => (
            <Press key={p} testID={`amount-${p}`} accessibilityLabel={`${p} ml`} accessibilityState={{ selected: preset === p }} haptics="select" onPress={() => setPreset(p)} style={[styles.amount, preset === p && styles.amountOn]}>
              <T w="medium" style={[styles.amountText, preset === p && { color: palette.white }]}>{p}</T>
              <T style={[styles.amountUnit, preset === p && { color: palette.white }]}>ml</T>
            </Press>
          ))}
          <Press testID="amount-custom" accessibilityState={{ selected: preset === 'custom' }} haptics="select" onPress={() => setPreset('custom')} style={[styles.amount, preset === 'custom' && styles.amountOn]}>
            <T w="medium" numberOfLines={1} style={[styles.amountText, { fontSize: 13 }, preset === 'custom' && { color: palette.white }]}>Lainnya</T>
          </Press>
        </View>
        {preset === 'custom' ? (
          <View>
            <View style={[styles.inputWrap, invalid && custom !== '' && { borderColor: palette.danger }]}>
              <TextInput
                testID="custom-amount"
                value={custom}
                onChangeText={(v) => setCustom(v.replace(/[^0-9]/g, '').slice(0, 4))}
                keyboardType="number-pad"
                placeholder="Contoh: 400"
                placeholderTextColor="#b5b5b5"
                style={styles.input}
                autoFocus
                onFocus={showAmount}
                returnKeyType="done"
                onSubmitEditing={save}
              />
              <T style={{ color: palette.gray, fontSize: 15 }}>ml</T>
            </View>
            <T style={[styles.hint, invalid && custom !== '' && { color: palette.danger }]}>
              Masukkan {AMOUNT_MIN} - {AMOUNT_MAX.toLocaleString('id-ID')} ml.
            </T>
          </View>
        ) : null}
      </ScrollView>
        <PrimaryButton
          testID="save-entry"
          label={saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : `+ Catat ${invalid ? '' : `${amount} ml`}`}
          onPress={save}
          disabled={invalid || saving || sugarMissing || status !== 'ready'}
          style={{ marginTop: 18 }}
        />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  label: { color: palette.gray, fontSize: 13, marginBottom: 10, marginTop: 6 },
  hint: { color: palette.gray, fontSize: 12, marginTop: 6 },
  drinkRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  drinkItem: { alignItems: 'center', gap: 6 },
  drinkBox: {
    width: 58, height: 56, borderRadius: 14, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: 'transparent',
    shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 1, height: 3 }, elevation: 2,
  },
  drinkBoxOn: { borderColor: palette.blue, backgroundColor: palette.mist },
  drinkLabel: { fontSize: 11, color: palette.gray },
  amountRow: { flexDirection: 'row', gap: 8 },
  amount: { flex: 1, minWidth: 60, height: 64, borderRadius: 16, backgroundColor: palette.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  sugar: { flex: 1, height: 44, borderRadius: 14, backgroundColor: palette.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  amountOn: { backgroundColor: palette.blue },
  amountText: { fontSize: 18, color: palette.navy },
  amountUnit: { fontSize: 12, color: palette.gray, marginTop: -2 },
  inputWrap: { marginTop: 12, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#adadad', borderRadius: 50, paddingHorizontal: 18, height: 52 },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 17, color: palette.navy, outlineStyle: 'none' } as object,
});
