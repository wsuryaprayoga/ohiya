import { akgWaterReference } from './hydration-knowledge';

export type DrinkType = 'water' | 'coffee' | 'tea' | 'milk' | 'soda';
export type SugarLevel = 'none' | 'less' | 'normal';

export interface HydrationEntry {
  id: string;
  drinkType: DrinkType;
  amountMl: number;
  timestamp: number;
  /** Only for non-water drinks. Missing means unknown (older records), never assumed. */
  sugar?: SugarLevel;
}

export const SUGARS: { level: SugarLevel; label: string }[] = [
  { level: 'none', label: 'No sugar' },
  { level: 'less', label: 'Less sugar' },
  { level: 'normal', label: 'Normal' },
];
export const sugarLabel = (l?: SugarLevel) => (l ? SUGARS.find((x) => x.level === l)?.label ?? null : null);
export const isSugar = (v: unknown): v is SugarLevel => v === 'none' || v === 'less' || v === 'normal';

/** Water never keeps a sugar value; other drinks keep a valid one or stay unknown. */
export function normalizeEntry<T extends HydrationEntry>(e: T): HydrationEntry {
  const { sugar, ...rest } = e;
  const base: HydrationEntry = { id: rest.id, drinkType: rest.drinkType, amountMl: rest.amountMl, timestamp: rest.timestamp };
  if (rest.drinkType !== 'water' && isSugar(sugar)) base.sugar = sugar;
  return base;
}

/** Accepted or dismissed step-based target recommendation for one local calendar day. */
export interface StepTargetDecision {
  status: 'accepted' | 'dismissed';
  bonusMl: number;
  baseMl: number;
  steps: number;
  decidedAt: number;
  /** No more recommendation alerts today; an accepted bonus stays in force. */
  suppressed?: boolean;
}

export type ActivityLevel = 'ringan' | 'sedang' | 'aktif';
export type Gender = 'laki-laki' | 'perempuan';
export type WeightUnit = 'kg' | 'lbs';
export type ExerciseFrequency = 'tidak-pernah' | 'jarang' | 'rutin';

export interface Settings {
  displayName: string;
  dailyTargetMl: number;
  targetMode: 'akg' | 'custom';
  weightKg: number | null;
  weightUnit: WeightUnit;
  gender: Gender | null;
  age: number | null;
  exerciseFrequency: ExerciseFrequency | null;
  activity: ActivityLevel;
  weekStart: 1 | 0; // 1 = Senin, 0 = Minggu
  haptics: boolean;
  reminder: { enabled: boolean; intervalHours: number; startHour: number; endHour: number };
}

export interface UserData {
  version: 1;
  entries: HydrationEntry[];
  settings: Settings;
  /** Keyed by local date YYYY-MM-DD. */
  stepTargets: Record<string, StepTargetDecision>;
}

export function dateKey(t: number) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export type HydrationStatus = 'low' | 'mid' | 'good';

/** Progress-based visual cue for the home screen, not a medical assessment. */
export function hydrationStatus(consumedMl: number, targetMl: number): HydrationStatus {
  const ratio = targetMl > 0 ? consumedMl / targetMl : 0;
  if (ratio >= 1) return 'good';
  if (ratio >= 0.5) return 'mid';
  return 'low';
}

export function hydrationStatusMessage(status: HydrationStatus) {
  if (status === 'good') return 'Target minuman tercatat tercapai. Pertahankan kebiasaan mencatat!';
  if (status === 'mid') return 'Minuman tercatat sudah mencapai separuh target pilihanmu.';
  return 'Minuman tercatat masih di bawah separuh target pilihanmu.';
}

/** Target follows the AKG baseline or an explicit manual override. */
export function targetForDay(data: Pick<UserData, 'settings' | 'stepTargets'>, _t: number) {
  return data.settings.dailyTargetMl;
}

export const TARGET_MIN = 1000;
export const TARGET_MAX = 5000;
export const TARGET_STEP = 250;
export const AMOUNT_MIN = 10;
export const AMOUNT_MAX = 2000;

export const DEFAULT_SETTINGS: Settings = {
  displayName: '',
  dailyTargetMl: 2500,
  targetMode: 'akg',
  weightKg: null,
  weightUnit: 'kg',
  gender: null,
  age: null,
  exerciseFrequency: null,
  activity: 'sedang',
  weekStart: 1,
  haptics: true,
  reminder: { enabled: false, intervalHours: 2, startHour: 7, endHour: 21 },
};

export const DRINKS: { type: DrinkType; label: string }[] = [
  { type: 'water', label: 'Air Putih' },
  { type: 'coffee', label: 'Kopi' },
  { type: 'tea', label: 'Teh' },
  { type: 'milk', label: 'Susu' },
  { type: 'soda', label: 'Soda' },
];

export const drinkLabel = (t: DrinkType) => DRINKS.find((d) => d.type === t)?.label ?? t;

export const DAY_MS = 86400000;
export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const HARI_PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function startOfDay(t: number | Date) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
export function addDays(t: number, n: number) {
  const d = new Date(t);
  d.setDate(d.getDate() + n);
  return d.getTime();
}
export function startOfWeek(t: number, weekStart: 0 | 1) {
  const d = new Date(startOfDay(t));
  const diff = (d.getDay() - weekStart + 7) % 7;
  return addDays(d.getTime(), -diff);
}
export function startOfMonth(t: number) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
export function addMonths(t: number, n: number) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime();
}

export const pad = (n: number) => String(n).padStart(2, '0');
export const fmtTime = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fmtDayMonth = (t: number) => {
  const d = new Date(t);
  return `${d.getDate()} ${BULAN_PENDEK[d.getMonth()]}`;
};
export const fmtLongDate = (t: number) => {
  const d = new Date(t);
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
};
export const fmtLiters = (ml: number) => (ml / 1000).toFixed(2);
export const fmtMl = (ml: number) => ml.toLocaleString('id-ID');

export function makeId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function totalBetween(entries: HydrationEntry[], from: number, to: number) {
  let s = 0;
  for (const e of entries) if (e.timestamp >= from && e.timestamp < to) s += e.amountMl;
  return s;
}

export function dailyTotals(entries: HydrationEntry[]) {
  const m = new Map<number, number>();
  for (const e of entries) {
    const k = startOfDay(e.timestamp);
    m.set(k, (m.get(k) ?? 0) + e.amountMl);
  }
  return m;
}

/** Consecutive days meeting target, ending today (or yesterday if today not yet met). */
export function currentStreak(entries: HydrationEntry[], target: number | ((t: number) => number), now = Date.now()) {
  const totals = dailyTotals(entries);
  const tgt = (t: number) => (typeof target === 'function' ? target(t) : target);
  let day = startOfDay(now);
  if ((totals.get(day) ?? 0) < tgt(day)) day = addDays(day, -1);
  let n = 0;
  while ((totals.get(day) ?? 0) >= tgt(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function bestStreak(entries: HydrationEntry[], target: number | ((t: number) => number)) {
  const days = [...dailyTotals(entries).entries()].filter(([day, v]) => v >= (typeof target === 'function' ? target(day) : target)).map(([k]) => k).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = 0;
  for (const d of days) {
    run = prev && startOfDay(addDays(prev, 1)) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function daysTargetMet(entries: HydrationEntry[], target: number | ((t: number) => number)) {
  let n = 0;
  for (const [day, v] of dailyTotals(entries)) if (v >= (typeof target === 'function' ? target(day) : target)) n++;
  return n;
}

/** Next reminder slot given in-app schedule; null when disabled or none left today. */
export function nextReminder(s: Settings['reminder'], now = Date.now()) {
  if (!s.enabled) return null;
  const base = startOfDay(now);
  for (let h = s.startHour; h <= s.endHour; h += s.intervalHours) {
    const t = base + h * 3600000;
    if (t > now) return t;
  }
  return base + DAY_MS + s.startHour * 3600000;
}

export function sanitizeData(raw: unknown): UserData {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<UserData>;
  const entries = Array.isArray(obj.entries)
    ? obj.entries.filter(
        (e): e is HydrationEntry =>
          !!e && typeof e.id === 'string' && typeof e.amountMl === 'number' && typeof e.timestamp === 'number' && DRINKS.some((d) => d.type === e.drinkType),
      ).map(normalizeEntry)
    : [];
  const stepTargets: Record<string, StepTargetDecision> = {};
  const rawTargets = (obj as { stepTargets?: unknown }).stepTargets;
  if (rawTargets && typeof rawTargets === 'object') {
    for (const [k, v] of Object.entries(rawTargets as Record<string, Partial<StepTargetDecision>>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !v || (v.status !== 'accepted' && v.status !== 'dismissed')) continue;
      const bonusMl = Number(v.bonusMl), baseMl = Number(v.baseMl);
      if (!Number.isFinite(bonusMl) || bonusMl < 0 || bonusMl > 500 || !Number.isFinite(baseMl) || baseMl < TARGET_MIN || baseMl > TARGET_MAX) continue;
      stepTargets[k] = { status: v.status, bonusMl, baseMl, steps: Number(v.steps) || 0, decidedAt: Number(v.decidedAt) || 0, ...(v.suppressed === true ? { suppressed: true } : {}) };
    }
  }
  const s = (obj.settings ?? {}) as Partial<Settings>;
  const gender = s.gender === 'laki-laki' || s.gender === 'perempuan' ? s.gender : null;
  const age = Number.isInteger(s.age) && s.age! >= 5 && s.age! <= 70 ? s.age! : null;
  const reference = akgWaterReference(age, gender);
  const targetMode = s.targetMode === 'custom' ? 'custom' : 'akg';
  const savedTarget = typeof s.dailyTargetMl === 'number' && Number.isFinite(s.dailyTargetMl)
    ? Math.min(TARGET_MAX, Math.max(TARGET_MIN, Math.round(s.dailyTargetMl)))
    : DEFAULT_SETTINGS.dailyTargetMl;
  return {
    version: 1,
    entries,
    stepTargets,
    settings: {
      ...DEFAULT_SETTINGS,
      ...s,
      gender,
      age,
      targetMode,
      dailyTargetMl: targetMode === 'akg' && reference ? reference.ml : savedTarget,
      weightUnit: s.weightUnit === 'lbs' ? 'lbs' : 'kg',
      exerciseFrequency: ['tidak-pernah', 'jarang', 'rutin'].includes(s.exerciseFrequency ?? '') ? s.exerciseFrequency! : null,
      reminder: { ...DEFAULT_SETTINGS.reminder, ...(s.reminder ?? {}) },
    },
  };
}

export const ONBOARDED_KEY = 'ohiya:onboarded';
