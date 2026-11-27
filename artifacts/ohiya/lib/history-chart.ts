export function cumulativeTotals(buckets: readonly number[]): number[] {
  const points = [0];
  let total = 0;
  for (const amount of buckets) {
    total += Math.max(0, amount);
    points.push(total);
  }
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
