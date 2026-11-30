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
  avgServing: number | null;
  commonBucket: TimeBucket | null;
  bucketShare: Record<TimeBucket, number>;
  longestGap: { hours: number; from: number; to: number } | null;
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
  if (!entries.some((e) => e.timestamp >= from && e.timestamp < addDays(from, days))) return null;
  let s = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    s += Math.min(1, totalBetween(entries, d, addDays(d, 1)) / tgtOf(target, d));
  }
  return Math.round((s / days) * 100);
}

export function weeklyInsight(all: HydrationEntry[], targetInput: TargetInput, weekStart: 0 | 1, anchor = Date.now()): WeeklyInsight {
  const from = startOfWeek(anchor, weekStart);
  const to = addDays(from, 7);
  const today = startOfDay(Date.now());
  const daysElapsed = today >= to ? 7 : today < from ? 0 : Math.round((today - from) / 86400000) + 1;
  const entries = all.filter((e) => e.timestamp >= from && e.timestamp < to).sort((a, b) => a.timestamp - b.timestamp);
  const total = entries.reduce((s, e) => s + e.amountMl, 0);
  const days = Math.max(1, daysElapsed);
  const score = daysElapsed ? scoreFor(all, from, days, targetInput) : null;
  const prevScore = scoreFor(all, addDays(from, -7), 7, targetInput);
  let targetSum = 0;
  for (let i = 0; i < days; i++) targetSum += tgtOf(targetInput, addDays(from, i));
  const target = Math.round(targetSum / days);

  const bucketCount: Record<TimeBucket, number> = { Pagi: 0, Siang: 0, Sore: 0, Malam: 0 };
  entries.forEach((e) => bucketCount[bucketOf(e.timestamp)]++);
  const bucketShare = { ...bucketCount };
  BUCKETS.forEach((b) => (bucketShare[b] = entries.length ? bucketCount[b] / entries.length : 0));
  const commonBucket = entries.length ? BUCKETS.reduce((a, b) => (bucketCount[b] > bucketCount[a] ? b : a)) : null;

  // longest gap between consecutive drinks within the same day
  let longestGap: WeeklyInsight['longestGap'] = null;
  for (let i = 1; i < entries.length; i++) {
    const a = entries[i - 1].timestamp;
    const b = entries[i].timestamp;
    if (startOfDay(a) !== startOfDay(b)) continue;
    const hours = (b - a) / 3600000;
    if (!longestGap || hours > longestGap.hours) longestGap = { hours, from: a, to: b };
  }

  const composition = DRINKS.map((d) => {
    const ml = entries.filter((e) => e.drinkType === d.type).reduce((s, e) => s + e.amountMl, 0);
    return { type: d.type, label: d.label, ml, share: total ? ml / total : 0 };
  }).sort((a, b) => b.ml - a.ml);
  const topDrink = total ? { label: composition[0].label, share: composition[0].share, ml: total } : null;

  let daysMet = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    if (totalBetween(all, d, addDays(d, 1)) >= tgtOf(targetInput, d)) daysMet++;
  }

  const avgServing = entries.length ? Math.round(total / entries.length) : null;
  const avgDaily = Math.round(total / days);

  const recs: string[] = [];
  if (entries.length) {
    if (avgDaily < target) {
      recs.push(`Rata-rata harianmu ${fmtLiters(avgDaily)} L, kurang ${fmtLiters(target - avgDaily)} L dari target. Tambahkan sekitar ${Math.ceil((target - avgDaily) / 250)} gelas kecil setiap hari.`);
    } else {
      recs.push(`Rata-rata harianmu sudah memenuhi target ${fmtLiters(target)} L. Pertahankan ritme ini.`);
    }
    if (longestGap && longestGap.hours >= 3) {
      recs.push(`Jeda terpanjangmu ${longestGap.hours.toFixed(1).replace('.', ',')} jam. Coba sisipkan satu gelas di tengah rentang itu.`);
    }
    if (bucketShare.Pagi < 0.15) recs.push('Catatan minum di pagi hari masih sedikit. Mulai hari dengan segelas air putih setelah bangun.');
    const water = composition.find((c) => c.type === 'water');
    if (water && water.share < 0.6) recs.push(`Air putih baru ${Math.round(water.share * 100)}% dari asupanmu. Utamakan air putih dibanding kopi, teh, atau soda.`);
    if (avgServing && avgServing < 200) recs.push(`Takaran rata-ratamu ${avgServing} ml. Gelas 250-330 ml bisa mengurangi frekuensi isi ulang.`);
  }
  return {
    from, to, entries, score, prevScore, avgDaily, daysElapsed, avgServing, commonBucket, bucketShare,
    longestGap, composition, topDrink, daysMet, avgTarget: target, recommendations: recs.slice(0, 3),
  };
}
