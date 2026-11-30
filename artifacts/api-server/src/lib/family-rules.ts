export const FAMILY_RETENTION_DAYS = 14;
export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
export function normalizedUsername(value: string) {
  return value.trim().toLowerCase();
}
export function calendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
/** UTC bounds allow calendar dates at either side of the international date line. */
export function familyDateBounds(now = new Date()) {
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - FAMILY_RETENTION_DAYS);
  const end = new Date(now);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}
export function validFamilyDays(days: { date: string }[], now = new Date()) {
  const bounds = familyDateBounds(now);
  return days.length <= FAMILY_RETENTION_DAYS &&
    new Set(days.map((d) => d.date)).size === days.length &&
    days.every((d) => calendarDate(d.date) && d.date >= bounds.start && d.date <= bounds.end);
}
export function familyPair(userId: string, peerId: string) {
  return [userId, peerId].sort() as [string, string];
}
