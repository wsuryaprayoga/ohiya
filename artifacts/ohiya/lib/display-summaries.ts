export function growthTotals(points: readonly { recruits: number; network: number }[]) {
  return points.reduce((sum, p) => ({ recruits: sum.recruits + p.recruits, network: sum.network + p.network }), { recruits: 0, network: 0 });
}

/** Never substitute yesterday's snapshot when today's summary is missing. */
export function familyToday(days: readonly { date: string; totalMl: number; targetMl: number; lastDrinkAt: string | null }[], today: string) {
  const day = days.find((d) => d.date === today);
  const totalMl = day?.totalMl ?? 0;
  const targetMl = day?.targetMl ?? 0;
  return { totalMl, targetMl, lastDrinkAt: day?.lastDrinkAt ?? null, percent: targetMl > 0 ? Math.round(totalMl / targetMl * 100) : 0 };
}
