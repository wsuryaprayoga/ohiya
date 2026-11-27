import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { fonts, palette } from '@/constants/colors';
import { ActivityLevel, ExerciseFrequency, fmtLiters, Gender, Settings, suggestedTarget, WeightUnit } from '@/lib/hydration';
import { formatWeight, isValidWeightKg, weightFromKg, weightToKg } from '@/lib/body-profile';
import { Press, PrimaryButton, Sheet, T } from '@/components/ui';
import { Dropdown, Option } from '@/components/Dropdown';

const GENDERS: Option<Gender>[] = [{ value: 'laki-laki', label: 'Laki-laki' }, { value: 'perempuan', label: 'Perempuan' }];
const AGES: Option<number>[] = Array.from({ length: 66 }, (_, i) => ({ value: i + 5, label: `${i + 5} tahun` }));
const ACTIVITIES: Option<ActivityLevel>[] = [{ value: 'ringan', label: 'Ringan' }, { value: 'sedang', label: 'Sedang' }, { value: 'aktif', label: 'Aktif' }];
const EXERCISE: Option<ExerciseFrequency>[] = [{ value: 'tidak-pernah', label: 'Tidak pernah' }, { value: 'jarang', label: 'Jarang' }, { value: 'rutin', label: 'Rutin' }];

const display = (kg: number | null, unit: WeightUnit) => (kg == null ? '' : String(Math.round(weightFromKg(kg, unit) * 10) / 10));

export function bodySummary(s: Settings) {
  if (!s.weightKg && !s.gender && s.age == null && !s.exerciseFrequency) return 'Belum diisi';
  const parts: string[] = [];
  if (s.weightKg) parts.push(`${formatWeight(s.weightKg, s.weightUnit)} ${s.weightUnit === 'kg' ? 'Kg' : 'Lbs'}`);
  if (s.age != null) parts.push(`${s.age} th`);
  parts.push(s.activity);
  return parts.join(' - ');
}

export function BodyProfileSheet({ visible, settings, onClose, onSave }: {
  visible: boolean; settings: Settings; onClose: () => void; onSave: (patch: Partial<Settings>) => Promise<boolean>;
}) {
  const [gender, setGender] = useState<Gender | null>(null);
  const [age, setAge] = useState<number | null>(null);
  const [unit, setUnit] = useState<WeightUnit>('kg');
  const [kg, setKg] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [activity, setActivity] = useState<ActivityLevel>('sedang');
  const [exercise, setExercise] = useState<ExerciseFrequency | null>(null);
  const [saving, setSaving] = useState(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (!visible) return;
    const s = settingsRef.current;
    setGender(s.gender ?? null); setAge(s.age ?? null); setUnit(s.weightUnit ?? 'kg');
    setKg(s.weightKg ?? null); setText(display(s.weightKg ?? null, s.weightUnit ?? 'kg'));
    setActivity(s.activity); setExercise(s.exerciseFrequency ?? null); setSaving(false);
  }, [visible]);

  const typed = text.trim() !== '';
  const kgValid = kg != null && isValidWeightKg(kg);
  const invalid = typed && !kgValid;
  const minor = age != null && age < 18;
  const suggestion = kgValid && !minor ? suggestedTarget(kg, activity) : null;

  const onText = (v: string) => {
    const clean = v.replace(/[^0-9.,]/g, '').slice(0, 6);
    setText(clean);
    const n = Number(clean.replace(',', '.'));
    setKg(clean && Number.isFinite(n) ? weightToKg(n, unit) : null);
  };
  const switchUnit = (u: WeightUnit) => { if (u === unit) return; setUnit(u); setText(display(kg, u)); };

  const submit = async () => {
    if (saving || invalid) return;
    setSaving(true);
    const patch: Partial<Settings> = {
      gender, age, weightUnit: unit, activity, exerciseFrequency: exercise,
      weightKg: kgValid ? kg : null,
    };
    if (suggestion) patch.dailyTargetMl = suggestion;
    const ok = await onSave(patch);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet visible={visible} onClose={saving ? () => {} : onClose} title="Profil tubuh">
        <KeyboardAwareScrollViewCompat bottomOffset={80} style={{ width: '100%', maxHeight: 620 }} keyboardShouldPersistTaps="handled" nestedScrollEnabled showsVerticalScrollIndicator={false} contentContainerStyle={{ width: '100%', paddingBottom: 8 }}>
          <Dropdown testID="gender" label="Jenis kelamin" value={gender} options={GENDERS} onChange={setGender} placeholder="Pilih jenis kelamin" />
          <Dropdown testID="age" label="Usia" value={age} options={AGES} onChange={setAge} placeholder="Pilih usia" />

          <T style={[st.label, { marginTop: 14 }]}>Berat badan</T>
          <View style={st.weightRow}>
            <TextInput testID="weight-input" value={text} onChangeText={onText} keyboardType="decimal-pad" placeholder={unit === 'kg' ? 'Contoh: 60' : 'Contoh: 132'} placeholderTextColor="#b5b5b5" style={[st.input, { flex: 1, minWidth: 0 }, invalid && { borderColor: palette.danger }]} />
            <View style={st.seg}>
              {(['kg', 'lbs'] as WeightUnit[]).map((u) => (
                <Press key={u} testID={`unit-${u}`} haptics="select" onPress={() => switchUnit(u)} style={[st.segBtn, unit === u && { backgroundColor: palette.blue }]}>
                  <T w="medium" style={{ fontSize: 14, color: unit === u ? palette.white : palette.navy }}>{u === 'kg' ? 'Kg' : 'Lbs'}</T>
                </Press>
              ))}
            </View>
          </View>
          {invalid ? <T style={[st.hint, { color: palette.danger }]}>Masukkan berat yang setara dengan 10 - 350 kg.</T> : null}

          <Dropdown testID="activity" label="Tingkat aktivitas" value={activity} options={ACTIVITIES} onChange={setActivity} />
          <Dropdown testID="exercise" label="Frekuensi olahraga" value={exercise} options={EXERCISE} onChange={setExercise} placeholder="Pilih frekuensi" />

          {minor ? (
            <View style={st.note}>
              <T style={{ fontSize: 12, color: palette.navy, lineHeight: 17 }}>Untuk usia di bawah 18 tahun, kebutuhan cairan berbeda dari orang dewasa. Konsultasikan target harian dengan orang tua atau tenaga kesehatan. Target saat ini tidak diubah otomatis.</T>
            </View>
          ) : (
            <T style={[st.hint, { marginTop: 12 }]}>
              {suggestion ? `Saran target: ${fmtLiters(suggestion)} L / hari (perkiraan umum 33 ml per kg ditambah aktivitas, bukan saran medis).` : 'Isi berat badan untuk melihat saran target.'}
            </T>
          )}
          <PrimaryButton label={saving ? 'Menyimpan...' : suggestion ? 'Simpan & pakai saran' : 'Simpan'} disabled={invalid || saving} onPress={submit} style={{ marginTop: 12 }} />
        </KeyboardAwareScrollViewCompat>
    </Sheet>
  );
}

const st = StyleSheet.create({
  label: { fontSize: 13, color: palette.gray, marginBottom: 8 },
  input: { height: 52, borderWidth: 1, borderColor: '#adadad', borderRadius: 50, paddingHorizontal: 18, fontFamily: fonts.regular, fontSize: 16, color: palette.navy },
  weightRow: { width: '100%', minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  seg: { flexDirection: 'row', flexShrink: 0, backgroundColor: palette.chip, borderRadius: 24, padding: 3, gap: 2 },
  segBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 12, color: palette.gray, marginTop: 6, lineHeight: 17 },
  note: { marginTop: 12, backgroundColor: palette.mist, borderWidth: 1, borderColor: palette.mistBorder, borderRadius: 12, padding: 12 },
});
