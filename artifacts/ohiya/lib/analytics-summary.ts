import type { HydrationBehaviorSummary } from '@workspace/api-client-react';
import type { HydrationEntry, Settings } from './hydration';

/** All admin date/hour buckets use WIB, independent of the device timezone. */
export function analyticsDate(timestamp: number): string {
  return new Date(timestamp + 7 * 3600000).toISOString().slice(0, 10);
}
export function analyticsHour(timestamp: number): number {
  return new Date(timestamp + 7 * 3600000).getUTCHours();
}
export function ageRange(age: number | null): HydrationBehaviorSummary['ageRange'] {
  if (age == null || age < 18 || age > 70) return 'unknown';
  if (age < 25) return '18-24';
  if (age < 35) return '25-34';
  if (age < 45) return '35-44';
  if (age < 55) return '45-54';
  return '55-70';
}

/** Only entries created after current consent, with no IDs, timestamps or sugar sent. */
export function behaviorSummary(
  entries: HydrationEntry[], settings: Settings, targetMl: number,
  consentAt: number, now: number, city: string | null,
): HydrationBehaviorSummary {
  const day = analyticsDate(now);
  const included = entries.filter((e) => e.timestamp >= consentAt && e.timestamp <= now && analyticsDate(e.timestamp) === day)
    .sort((a, b) => a.timestamp - b.timestamp);
  const types = ['water', 'coffee', 'tea', 'milk', 'soda'] as const;
  const drinks = types.map((type) => ({ type, ml: 0, count: 0 }));
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, ml: 0, count: 0 }));
  const gaps = new Map<number, { hour: number; minutes: number; count: number }>();
  included.forEach((entry, i) => {
    const drink = drinks.find((d) => d.type === entry.drinkType)!;
    drink.ml += entry.amountMl;
    drink.count++;
    const hour = analyticsHour(entry.timestamp);
    hours[hour].ml += entry.amountMl;
    hours[hour].count++;
    if (i > 0) {
      // Attribute a gap to the hour of its starting drink, not the following drink.
      const gapHour = analyticsHour(included[i - 1].timestamp);
      const gap = gaps.get(gapHour) ?? { hour: gapHour, minutes: 0, count: 0 };
      gap.minutes += (entry.timestamp - included[i - 1].timestamp) / 60000;
      gap.count++;
      gaps.set(gapHour, gap);
    }
  });
  return {
    totalMl: included.reduce((sum, e) => sum + e.amountMl, 0), targetMl,
    drinkCount: included.length, drinks, hours, gaps: [...gaps.values()],
    gender: settings.gender === 'perempuan' ? 'female' : settings.gender === 'laki-laki' ? 'male' : 'unknown',
    ageRange: ageRange(settings.age),
    activity: settings.activity === 'ringan' ? 'low' : settings.activity === 'sedang' ? 'medium' : settings.activity === 'aktif' ? 'high' : 'unknown',
    exercise: settings.exerciseFrequency === 'tidak-pernah' ? 'never' : settings.exerciseFrequency === 'jarang' ? 'occasional' : settings.exerciseFrequency === 'rutin' ? 'regular' : 'unknown',
    city: city?.trim().slice(0, 100) || null,
  };
}
