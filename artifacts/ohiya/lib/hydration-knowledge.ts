import type { Settings } from './hydration';

/**
 * Product knowledge supplied in Ohiya Hydration Knowledge Base v1.0 (2026-12-02).
 * AKG values are total-water references. The app's mapping them to the tracking
 * target is a separate, explicit product-owner decision, not a clinical claim.
 */
export const HYDRATION_KNOWLEDGE = {
  version: '1.0',
  reviewedAt: '2026-12-02',
  sourceId: 'ID_AKG_2019',
  title: 'Permenkes RI No. 28 Tahun 2019',
  publisher: 'Kementerian Kesehatan RI',
  url: 'https://peraturan.bpk.go.id/Details/138621/permenkes-no-28-tahun-2019',
  metric: 'total_water_adequate_intake',
  unit: 'ml/day',
  note: 'Acuan air total mencakup air dari makanan dan semua minuman; bukan target air putih atau resep individual.',
  safety: 'Jika ada pembatasan cairan, kondisi khusus, kehamilan atau menyusui, ikuti arahan tenaga kesehatan. Jangan minum banyak sekaligus untuk mengejar angka.',
} as const;

// Closed month boundaries remove ambiguity at transitions. The 65–80 year
// group includes age 80; the final group begins after the 80th year.
export const AKG_WATER = [
  { label: '0–5 bulan', minMonths: 0, maxMonths: 5, maleMl: 700, femaleMl: 700 },
  { label: '6–11 bulan', minMonths: 6, maxMonths: 11, maleMl: 900, femaleMl: 900 },
  { label: '1–3 tahun', minMonths: 12, maxMonths: 47, maleMl: 1150, femaleMl: 1150 },
  { label: '4–6 tahun', minMonths: 48, maxMonths: 83, maleMl: 1450, femaleMl: 1450 },
  { label: '7–9 tahun', minMonths: 84, maxMonths: 119, maleMl: 1650, femaleMl: 1650 },
  { label: '10–12 tahun', minMonths: 120, maxMonths: 155, maleMl: 1850, femaleMl: 1850 },
  { label: '13–15 tahun', minMonths: 156, maxMonths: 191, maleMl: 2100, femaleMl: 2100 },
  { label: '16–18 tahun', minMonths: 192, maxMonths: 227, maleMl: 2300, femaleMl: 2150 },
  { label: '19–29 tahun', minMonths: 228, maxMonths: 359, maleMl: 2500, femaleMl: 2350 },
  { label: '30–49 tahun', minMonths: 360, maxMonths: 599, maleMl: 2500, femaleMl: 2350 },
  { label: '50–64 tahun', minMonths: 600, maxMonths: 779, maleMl: 2500, femaleMl: 2350 },
  { label: '65–80 tahun', minMonths: 780, maxMonths: 971, maleMl: 1800, femaleMl: 1550 },
  { label: '>80 tahun', minMonths: 972, maxMonths: Infinity, maleMl: 1600, femaleMl: 1400 },
] as const;

// Informational AKG additions only. Never applied to a beverage target.
export const AKG_SPECIAL_REFERENCE = {
  pregnancyTrimester1: 300,
  pregnancyTrimester2: 300,
  pregnancyTrimester3: 300,
  breastfeedingFirst6Months: 800,
  breastfeedingSecond6Months: 650,
} as const;

export function akgWaterReference(ageYears: number | null, gender: 'laki-laki' | 'perempuan' | null) {
  if (ageYears == null || !Number.isInteger(ageYears) || ageYears < 0 || ageYears > 120) return null;
  const row = AKG_WATER.find((r) => ageYears * 12 >= r.minMonths && ageYears * 12 <= r.maxMonths);
  if (!row || (ageYears >= 10 && gender == null)) return null;
  return {
    ageGroup: row.label,
    ml: gender === 'perempuan' ? row.femaleMl : row.maleMl,
    metric: HYDRATION_KNOWLEDGE.metric,
    unit: HYDRATION_KNOWLEDGE.unit,
    sourceId: HYDRATION_KNOWLEDGE.sourceId,
  };
}

export function applyAkgTargetSettings(current: Settings, patch: Partial<Settings>): Settings {
  const settings = { ...current, ...patch, reminder: { ...current.reminder, ...(patch.reminder ?? {}) } };
  const profileChanged = patch.age !== undefined || patch.gender !== undefined;
  if (patch.targetMode === 'akg') {
    const reference = akgWaterReference(settings.age, settings.gender);
    if (reference) settings.dailyTargetMl = reference.ml;
    else settings.targetMode = 'custom';
  } else if (patch.dailyTargetMl !== undefined) {
    settings.targetMode = 'custom';
  } else if (profileChanged && current.targetMode === 'akg') {
    const reference = akgWaterReference(settings.age, settings.gender);
    if (reference) settings.dailyTargetMl = reference.ml;
    else settings.targetMode = 'custom';
  }
  return settings;
}

export function walkingContext(steps: number | null) {
  if (steps == null || !Number.isFinite(steps) || steps < 0) return {
    band: 'unknown', title: 'Langkah belum tersedia',
    message: 'Izinkan sensor bila ingin menambahkan konteks aktivitas. Tanpa data langkah, Ohiya tidak menebak aktivitasmu.',
  };
  if (steps <= 2000) return {
    band: '0–2.000', title: 'Aktivitas jalan tercatat',
    message: 'Langkah adalah sinyal gerak, bukan ukuran kebutuhan cairan. Tetap ikuti jadwal minum pilihanmu.',
  };
  if (steps <= 5000) return {
    band: '2.001–5.000', title: 'Rutinitas jalan bertambah',
    message: 'Ada lebih banyak aktivitas jalan tercatat. Siapkan akses minum saat jeda dan sesuaikan dengan kondisimu, tanpa mengejar tambahan volume tertentu.',
  };
  if (steps <= 10000) return {
    band: '5.001–10.000', title: 'Banyak aktivitas jalan tercatat',
    message: 'Perhatikan jeda dan akses minum di sela aktivitas, terutama bila terasa panas atau berkeringat. Langkah tidak dikonversi menjadi tambahan ml.',
  };
  return {
    band: '>10.000', title: 'Aktivitas jalan tinggi dalam catatan',
    message: 'Ambil jeda sesuai kebutuhan. Untuk aktivitas panjang atau berat, ikuti rencana minum individual dari pelatih atau tenaga kesehatan; jangan minum berlebihan.',
  };
}

/** Product copy threshold, not a physiological ml coefficient. */
export function hotWeatherContext(temperatureC: number | null) {
  return temperatureC != null && Number.isFinite(temperatureC) && temperatureC >= 30
    ? 'Cuaca terasa panas. Pastikan minuman mudah dijangkau dan sesuaikan aktivitas dengan kondisimu. Target tidak dinaikkan otomatis.'
    : null;
}
