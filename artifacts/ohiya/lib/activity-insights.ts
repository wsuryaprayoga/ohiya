import type { DailyStepRecord } from './activity';
import { addDays, dateKey, startOfDay } from './hydration';
import type { HydrationEntry } from './hydration';
import { weatherCondition } from './weather';

export interface HistoricalWeatherDay {
  date: string;
  meanTemperatureC: number | null;
  weatherCode: number | null;
}

export type IntakeCategory = 'kurang' | 'sedang' | 'target';
export type ActivityGroupKey = 'lighter' | 'moderate' | 'more';

export interface ActivityWeatherGroup {
  key: ActivityGroupKey;
  label: string;
  intakeCategory: IntakeCategory;
  matchedDays: number;
  averageTemperatureC: number | null;
  commonWeather: string | null;
}

export interface ActivityWeatherInsight {
  matchedDays: number;
  groups: ActivityWeatherGroup[];
}

const ACTIVITY_GROUPS: { key: ActivityGroupKey; label: string }[] = [
  { key: 'lighter', label: 'Aktivitas jalan lebih ringan' },
  { key: 'moderate', label: 'Aktivitas jalan sedang' },
  { key: 'more', label: 'Aktivitas jalan lebih tinggi' },
];

export function intakeCategoryForRatio(ratio: number): IntakeCategory | null {
  if (!Number.isFinite(ratio) || ratio < 0) return null;
  if (ratio >= 1) return 'target';
  if (ratio >= 0.5) return 'sedang';
  return 'kurang';
}

function activityGroupForSteps(steps: number): ActivityGroupKey | null {
  if (!Number.isFinite(steps) || steps < 0) return null;
  if (steps <= 2000) return 'lighter';
  if (steps <= 5000) return 'moderate';
  return 'more';
}

function localDateStart(key: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const [year, month, day] = key.split('-').map(Number);
  const value = new Date(year, month - 1, day);
  return value.getFullYear() === year && value.getMonth() === month - 1 && value.getDate() === day
    ? value.getTime()
    : null;
}

function validWeather(day: HistoricalWeatherDay | undefined): day is HistoricalWeatherDay {
  return Boolean(day && (
    (day.meanTemperatureC != null && Number.isFinite(day.meanTemperatureC) && day.meanTemperatureC >= -100 && day.meanTemperatureC <= 70) ||
    (day.weatherCode != null && Number.isInteger(day.weatherCode) && day.weatherCode >= 0 && day.weatherCode <= 99)
  ));
}

export function activityWeatherInsight(input: {
  steps: DailyStepRecord[];
  entries: HydrationEntry[];
  weather: HistoricalWeatherDay[];
  targetFor: (dayStart: number) => number;
  startDate: string;
  endDate: string;
  now?: number;
}): ActivityWeatherInsight {
  const start = localDateStart(input.startDate);
  const end = localDateStart(input.endDate);
  if (start == null || end == null || end < start) return { matchedDays: 0, groups: [] };

  const stepByDate = new Map(input.steps.map((record) => [record.date, record.steps]));
  const drinkByDate = new Map<string, number>();
  for (const entry of input.entries) {
    if (!Number.isFinite(entry.timestamp) || !Number.isFinite(entry.amountMl) || entry.amountMl < 0) continue;
    const key = dateKey(entry.timestamp);
    drinkByDate.set(key, (drinkByDate.get(key) ?? 0) + entry.amountMl);
  }
  const weatherByDate = new Map(input.weather.map((day) => [day.date, day]));
  const today = startOfDay(input.now ?? Date.now());
  const groups = new Map<ActivityGroupKey, {
    ratios: number[];
    temperatures: number[];
    weatherLabels: Map<string, number>;
  }>();
  let matchedDays = 0;

  for (let dayStart = start; dayStart <= end && dayStart < today; dayStart = addDays(dayStart, 1)) {
    const key = dateKey(dayStart);
    const steps = stepByDate.get(key);
    const amount = drinkByDate.get(key);
    const weather = weatherByDate.get(key);
    const target = input.targetFor(dayStart);
    if (steps == null || amount == null || !validWeather(weather) || !Number.isFinite(target) || target <= 0) continue;
    const activityGroup = activityGroupForSteps(steps);
    const category = intakeCategoryForRatio(amount / target);
    if (!activityGroup || !category) continue;

    matchedDays++;
    const group = groups.get(activityGroup) ?? { ratios: [], temperatures: [], weatherLabels: new Map<string, number>() };
    group.ratios.push(amount / target);
    if (weather.meanTemperatureC != null && Number.isFinite(weather.meanTemperatureC)) {
      group.temperatures.push(weather.meanTemperatureC);
    }
    if (weather.weatherCode != null) {
      const label = weatherCondition(weather.weatherCode).label;
      group.weatherLabels.set(label, (group.weatherLabels.get(label) ?? 0) + 1);
    }
    groups.set(activityGroup, group);
  }

  if (matchedDays < 3) return { matchedDays, groups: [] };
  const summaries = ACTIVITY_GROUPS.flatMap(({ key, label }) => {
    const group = groups.get(key);
    if (!group || group.ratios.length < 2) return [];
    const averageRatio = group.ratios.reduce((sum, ratio) => sum + ratio, 0) / group.ratios.length;
    const intakeCategory = intakeCategoryForRatio(averageRatio);
    if (!intakeCategory) return [];
    const averageTemperatureC = group.temperatures.length
      ? Math.round((group.temperatures.reduce((sum, value) => sum + value, 0) / group.temperatures.length) * 10) / 10
      : null;
    const commonWeather = [...group.weatherLabels.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
    return [{
      key,
      label,
      intakeCategory,
      matchedDays: group.ratios.length,
      averageTemperatureC,
      commonWeather,
    }];
  });
  return { matchedDays, groups: summaries };
}
