export type AchievementStats = {
  totalMl: number;
  targetDays: number;
  bestStreak: number;
  recruits: number | null;
  bestDailySteps: number;
};

export function achievements(stats: AchievementStats) {
  return [
    { id: 'first-drop', name: 'First Drop', requirement: 'Minum 1 liter pertama', value: stats.totalMl, target: 1000, unit: 'ml' },
    { id: 'hydro-hero', name: 'Hydro Hero', requirement: 'Target hidrasi 100% dalam sehari', value: stats.targetDays, target: 1, unit: 'hari' },
    { id: '7-day-flow', name: '7-Day Flow', requirement: 'Streak 1 minggu', value: stats.bestStreak, target: 7, unit: 'hari beruntun' },
    { id: 'consistency-master', name: 'Consistency Master', requirement: 'Streak 4 minggu', value: stats.bestStreak, target: 28, unit: 'hari beruntun' },
    { id: 'buddy-drop', name: 'Buddy Drop', requirement: 'Mengajak 1 teman', value: stats.recruits, target: 1, unit: 'rekrutan langsung Duta' },
    { id: 'hydro-connector', name: 'Hydro Connector', requirement: 'Mengajak 10 teman', value: stats.recruits, target: 10, unit: 'rekrutan langsung Duta' },
    { id: 'hydro-legend', name: 'Hydro Legend', requirement: 'Mengajak 30 teman', value: stats.recruits, target: 30, unit: 'rekrutan langsung Duta' },
    { id: 'first-steps', name: 'First Steps', requirement: 'Mencapai 2.000 langkah', value: stats.bestDailySteps, target: 2000, unit: 'langkah dalam sehari' },
    { id: 'active-walker', name: 'Active Walker', requirement: 'Mencapai 5.000 langkah', value: stats.bestDailySteps, target: 5000, unit: 'langkah dalam sehari' },
    { id: 'step-champion', name: 'Step Champion', requirement: 'Mencapai 10.000 langkah', value: stats.bestDailySteps, target: 10000, unit: 'langkah dalam sehari' },
  ].map((badge) => ({ ...badge, earned: badge.value !== null && badge.value >= badge.target }));
}

/** Old storage contains only today's count; never invent past step history. */
export function restoredBestSteps(raw: unknown): number {
  if (!raw || typeof raw !== 'object') return 0;
  const state = raw as { steps?: unknown; bestDailySteps?: unknown };
  const safe = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
  return Math.max(safe(state.steps), safe(state.bestDailySteps));
}
