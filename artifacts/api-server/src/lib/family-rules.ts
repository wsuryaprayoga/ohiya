export const FAMILY_RETENTION_DAYS = 14;
export const FAMILY_LAST_DRINK_CONSENT_VERSION = 2;
export const FAMILY_CONNECTION_SHARE_CONSENT_VERSION = 1;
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
export function validFamilyDays(days: { date: string; totalMl?: number; lastDrinkAt?: string | Date | null }[], now = new Date()) {
  const bounds = familyDateBounds(now);
  return days.length <= FAMILY_RETENTION_DAYS &&
    new Set(days.map((d) => d.date)).size === days.length &&
    days.every((d) => {
      if (!calendarDate(d.date) || d.date < bounds.start || d.date > bounds.end) return false;
      if (d.lastDrinkAt == null) return true;
      const timestamp = d.lastDrinkAt instanceof Date ? d.lastDrinkAt.getTime() : Date.parse(d.lastDrinkAt);
      if (!Number.isFinite(timestamp)) return false;
      const canonical = d.lastDrinkAt instanceof Date || new Date(timestamp).toISOString() === d.lastDrinkAt;
      // The day is local to the owner. Allow UTC offsets -12..+14 without collecting location/time zone.
      const midnight = Date.parse(`${d.date}T00:00:00Z`);
      return canonical &&
        (d.totalMl == null || d.totalMl > 0) &&
        timestamp >= midnight - 14 * 3_600_000 && timestamp < midnight + 36 * 3_600_000 &&
        timestamp <= now.getTime() + 15 * 60_000 &&
        timestamp >= now.getTime() - (FAMILY_RETENTION_DAYS + 2) * 86_400_000;
    });
}
export function familyPair(userId: string, peerId: string) {
  return [userId, peerId].sort() as [string, string];
}
