import { addDays, DRINKS, DrinkType, fmtLiters, HydrationEntry, startOfDay, startOfWeek, totalBetween } from './hydration';

export type TimeBucket = 'Pagi' | 'Siang' | 'Sore' | 'Malam';
export const BUCKETS: TimeBucket[] = ['Pagi', 'Siang', 'Sore', 'Malam'];
export function bucketOf(t: number): TimeBucket {
  const h = new Date(t).getHours();
  if (h >= 4 && h < 11) return 'Pagi';
  if (h >= 11 && h < 15) return 'Siang';
  if (h >= 15 && h < 19) return 'Sore';
  return 'Malam';
}

export interface WeeklyInsight {
  from: number;
  to: number;
  entries: HydrationEntry[];
  score: number | null;
  prevScore: number | null;
  avgDaily: number;
  daysElapsed: number;
  recordedDays: number;
  prevRecordedDays: number;
  avgServing: number | null;
  commonBucket: TimeBucket | null;
  bucketShare: Record<TimeBucket, number>;
  avgGapHours: number | null;
  commonGapWindow: { fromHour: number; toHour: number; count: number } | null;
  gapCount: number;
  composition: { type: DrinkType; label: string; ml: number; share: number }[];
  topDrink: { label: string; share: number; ml: number } | null;
  daysMet: number;
  /** Average of the actual per-day targets over elapsed days (date-aware). */
  avgTarget: number;
  recommendations: string[];
}

export type TargetInput = number | ((dayStart: number) => number);
const tgtOf = (t: TargetInput, d: number) => (typeof t === 'function' ? t(d) : t);

function scoreFor(entries: HydrationEntry[], from: number, days: number, target: TargetInput) {
  let s = 0;
  let recorded = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    const total = totalBetween(entries, d, addDays(d, 1));
    if (!entries.some((e) => e.timestamp >= d && e.timestamp < addDays(d, 1))) continue;
    recorded++;
    s += Math.min(1, total / Math.max(1, tgtOf(target, d)));
  }
  return recorded ? Math.round((s / recorded) * 100) : null;
}

export function weeklyInsight(all: HydrationEntry[], targetInput: TargetInput, weekStart: 0 | 1, anchor = Date.now()): WeeklyInsight {
  const from = startOfWeek(anchor, weekStart);
  const to = addDays(from, 7);
  const today = startOfDay(Date.now());
  const daysElapsed = today >= to ? 7 : today < from ? 0 : Math.round((today - from) / 86400000) + 1;
  const entries = all.filter((e) => e.timestamp >= from && e.timestamp < to && e.timestamp <= Date.now()).sort((a, b) => a.timestamp - b.timestamp);
  const recordedDates = new Set(entries.map((e) => startOfDay(e.timestamp)));
  const recordedDays = recordedDates.size;
  const total = entries.reduce((s, e) => s + e.amountMl, 0);
  const days = Math.max(1, daysElapsed);
  const score = daysElapsed ? scoreFor(entries, from, days, targetInput) : null;
  // Compare the same number of elapsed days, never a partial week to a full week.
  const previousEntries = all.filter((e) => e.timestamp <= Date.now());
  const prevScore = scoreFor(previousEntries, addDays(from, -7), days, targetInput);
  const prevRecordedDays = new Set(previousEntries.filter((e) => e.timestamp >= addDays(from, -7) && e.timestamp < addDays(from, -7 + days)).map((e) => startOfDay(e.timestamp))).size;
  let targetSum = 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(from, i);
    if (!recordedDays || recordedDates.has(day)) targetSum += tgtOf(targetInput, day);
  }
  const target = Math.round(targetSum / (recordedDays || days));

  const bucketCount: Record<TimeBucket, number> = { Pagi: 0, Siang: 0, Sore: 0, Malam: 0 };
  entries.forEach((e) => bucketCount[bucketOf(e.timestamp)]++);
  const bucketShare = { ...bucketCount };
  BUCKETS.forEach((b) => (bucketShare[b] = entries.length ? bucketCount[b] / entries.length : 0));
  const commonBucket = entries.length ? BUCKETS.reduce((a, b) => (bucketCount[b] > bucketCount[a] ? b : a)) : null;

  // Average and common clock-time window across consecutive entries on the
  // same local day only; overnight/sleep periods are not inferred.
  const gaps: { hours: number; fromHour: number; toHour: number }[] = [];
  for (let i = 1; i < entries.length; i++) {
    const a = entries[i - 1].timestamp;
    const b = entries[i].timestamp;
    if (startOfDay(a) !== startOfDay(b)) continue;
    const hours = (b - a) / 3600000;
    if (hours <= 0) continue;
    gaps.push({ hours, fromHour: new Date(a).getHours(), toHour: new Date(b).getHours() });
  }
  const avgGapHours = gaps.length ? gaps.reduce((sum, gap) => sum + gap.hours, 0) / gaps.length : null;
  const gapWindows = new Map<string, { fromHour: number; toHour: number; count: number }>();
  gaps.forEach((gap) => {
    const key = `${gap.fromHour}:${gap.toHour}`;
    const current = gapWindows.get(key);
    if (current) current.count++;
    else gapWindows.set(key, { fromHour: gap.fromHour, toHour: gap.toHour, count: 1 });
  });
  const commonGapWindow = [...gapWindows.values()]
    .sort((a, b) => b.count - a.count || a.fromHour - b.fromHour || a.toHour - b.toHour)[0] ?? null;

  const composition = DRINKS.map((d) => {
    const ml = entries.filter((e) => e.drinkType === d.type).reduce((s, e) => s + e.amountMl, 0);
    return { type: d.type, label: d.label, ml, share: total ? ml / total : 0 };
  }).sort((a, b) => b.ml - a.ml);
  const topDrink = total ? { label: composition[0].label, share: composition[0].share, ml: total } : null;

  let daysMet = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    if (totalBetween(entries, d, addDays(d, 1)) >= tgtOf(targetInput, d)) daysMet++;
  }

  const avgServing = entries.length ? Math.round(total / entries.length) : null;
  // Missing logs are unknown intake, not zero consumption.
  const avgDaily = recordedDays ? Math.round(total / recordedDays) : 0;

  const recs: string[] = [];
  if (entries.length) {
    recs.push(`Berdasarkan ${recordedDays} dari ${daysElapsed} hari yang memiliki catatan, rata-rata minuman tercatat ${fmtLiters(avgDaily)} L. Hari tanpa catatan tidak berarti tidak minum.`);
    if (bucketShare.Pagi < 0.15) recs.push('Catatan pagi relatif sedikit. Jika sesuai rutinitasmu, atur pengingat dalam jam terjaga; jangan mengejar volume sekaligus.');
    const water = composition.find((c) => c.type === 'water');
    if (water && water.share < 0.6) recs.push(`Air putih mencakup ${Math.round(water.share * 100)}% minuman yang dicatat. Proporsi ini menggambarkan catatanmu, bukan penilaian kecukupan cairan.`);
  }
  return {
    from, to, entries, score, prevScore, avgDaily, daysElapsed, recordedDays, prevRecordedDays, avgServing, commonBucket, bucketShare,
    avgGapHours, commonGapWindow, gapCount: gaps.length, composition, topDrink, daysMet, avgTarget: target, recommendations: recs.slice(0, 3),
  };
}
