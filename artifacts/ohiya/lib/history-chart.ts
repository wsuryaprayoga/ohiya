export function cumulativeTotals(buckets: readonly number[]): number[] {
  const points = [0];
  let total = 0;
  for (const amount of buckets) {
    total += Math.max(0, amount);
    points.push(total);
  }
  return points;
}

/**
 * Actual record times, not the right edge of a four-hour bucket.
 * Today's line ends at now; a completed day's line can end at midnight.
 */
export function dailyHistoryTimeline(
  entries: readonly { timestamp: number; amountMl: number }[],
  from: number,
  to: number,
  now: number,
): { timestamp: number; ml: number }[] {
  const end = Math.max(from, Math.min(to, now));
  const records = entries.filter((entry) => entry.timestamp >= from && entry.timestamp < to && entry.timestamp <= end)
    .sort((a, b) => a.timestamp - b.timestamp);
  const points = [{ timestamp: from, ml: 0 }];
  let total = 0;
  for (const record of records) {
    total += Math.max(0, record.amountMl);
    const previous = points[points.length - 1];
    if (previous.timestamp === record.timestamp) previous.ml = total;
    else points.push({ timestamp: record.timestamp, ml: total });
  }
  if (points[points.length - 1].timestamp < end) points.push({ timestamp: end, ml: total });
  return points;
}

export function dailyChartAxis(consumedPeakMl: number, targetMl: number) {
  const requiredLiters = Math.max(4, Math.ceil(Math.max(0, consumedPeakMl, targetMl) / 1000));
  const tickStepLiters = requiredLiters <= 6 ? 1 : Math.ceil(requiredLiters / 4);
  const maxLiters = Math.ceil(requiredLiters / tickStepLiters) * tickStepLiters;
  const ticksMl = Array.from(
    { length: maxLiters / tickStepLiters + 1 },
    (_, index) => (maxLiters - index * tickStepLiters) * 1000,
  );
  return { maxMl: maxLiters * 1000, ticksMl };
}
