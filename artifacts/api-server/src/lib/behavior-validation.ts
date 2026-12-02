import type { HydrationBehaviorSummary } from "@workspace/api-zod";

/** Validate redundant totals so charts cannot disagree about the same daily data. */
export function validBehaviorSummary(summary: HydrationBehaviorSummary): boolean {
  const sum = <T>(items: T[], value: (item: T) => number) => items.reduce((total, item) => total + value(item), 0);
  if (new Set(summary.drinks.map((item) => item.type)).size !== 5) return false;
  if (new Set(summary.hours.map((item) => item.hour)).size !== 24) return false;
  if (new Set(summary.gaps.map((item) => item.hour)).size !== summary.gaps.length) return false;
  if (sum(summary.drinks, (item) => item.ml) !== summary.totalMl ||
      sum(summary.hours, (item) => item.ml) !== summary.totalMl ||
      sum(summary.drinks, (item) => item.count) !== summary.drinkCount ||
      sum(summary.hours, (item) => item.count) !== summary.drinkCount) return false;
  if ([...summary.drinks, ...summary.hours].some((item) => (item.count === 0) !== (item.ml === 0))) return false;
  if (sum(summary.gaps, (item) => item.count) !== Math.max(0, summary.drinkCount - 1)) return false;
  if (sum(summary.gaps, (item) => item.minutes) > 1440) return false;
  return summary.city === null || summary.city.trim().length > 0;
}
