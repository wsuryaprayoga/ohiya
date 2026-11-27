import { addDays, addMonths, fmtDayMonth, startOfDay, startOfMonth, startOfWeek } from './hydration';

export type PeriodMode = 'day' | 'week' | 'month';

export function periodStart(anchor: number, mode: PeriodMode, weekStart: 0 | 1) {
  return mode === 'day' ? startOfDay(anchor) : mode === 'week' ? startOfWeek(anchor, weekStart) : startOfMonth(anchor);
}

/** Normalize before shifting and clamp in the handler as well as the UI. */
export function shiftPeriod(anchor: number, mode: PeriodMode, direction: number, weekStart: 0 | 1, now = Date.now()) {
  const from = periodStart(anchor, mode, weekStart);
  const shifted = mode === 'month' ? addMonths(from, direction) : addDays(from, direction * (mode === 'week' ? 7 : 1));
  return Math.min(shifted, periodStart(now, mode, weekStart));
}

export function formatDateRange(from: number, toInclusive: number) {
  const a = new Date(from).getFullYear();
  const b = new Date(toInclusive).getFullYear();
  return `${fmtDayMonth(from)}${a !== b ? ` ${a}` : ''} – ${fmtDayMonth(toInclusive)} ${b}`;
}
