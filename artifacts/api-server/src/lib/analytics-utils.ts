import { lt } from "drizzle-orm";
import { analyticsAdminAudit, analyticsConsentHistory, analyticsEvents, db } from "@workspace/db";
import { logger } from "./logger";

export const ANALYTICS_RETENTION_DAYS = 180;
export const ADMIN_AUDIT_RETENTION_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

export function jakartaDateKey(value = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function addCalendarDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isValidAnalyticsRange(from: unknown, to: unknown, now = new Date()): from is string {
  if (!isCalendarDate(from) || !isCalendarDate(to)) return false;
  if (from > to || to > jakartaDateKey(now)) return false;
  const spanDays = (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS;
  return spanDays < ANALYTICS_RETENTION_DAYS;
}

export function isAllowedEventDate(eventDate: unknown, consentEnabledAt: Date, now = new Date()): eventDate is string {
  if (!isCalendarDate(eventDate)) return false;
  const today = jakartaDateKey(now);
  const earliestAccepted = addCalendarDays(today, -1);
  const latestAccepted = addCalendarDays(today, 1);
  const earliestAfterConsent = addCalendarDays(jakartaDateKey(consentEnabledAt), -1);
  return eventDate >= earliestAccepted && eventDate <= latestAccepted && eventDate >= earliestAfterConsent;
}

export function jakartaStartOfDay(day: string): Date {
  return new Date(`${day}T00:00:00.000+07:00`);
}

export function jakartaEndOfDayExclusive(day: string): Date {
  return jakartaStartOfDay(addCalendarDays(day, 1));
}

export function monthKeysBetween(from: string, to: string): string[] {
  const cursor = new Date(`${from.slice(0, 7)}-01T00:00:00.000Z`);
  const end = new Date(`${to.slice(0, 7)}-01T00:00:00.000Z`);
  const months: string[] = [];
  while (cursor <= end) {
    months.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

export async function purgeExpiredAnalyticsData(now = new Date()): Promise<void> {
  const eventCutoff = new Date(now.getTime() - ANALYTICS_RETENTION_DAYS * DAY_MS);
  const auditCutoff = new Date(now.getTime() - ADMIN_AUDIT_RETENTION_DAYS * DAY_MS);
  await db.delete(analyticsEvents).where(lt(analyticsEvents.receivedAt, eventCutoff));
  await db.delete(analyticsAdminAudit).where(lt(analyticsAdminAudit.occurredAt, auditCutoff));
  await db.delete(analyticsConsentHistory).where(lt(analyticsConsentHistory.occurredAt, auditCutoff));
}

export function scheduleAnalyticsRetentionCleanup(): void {
  const run = async () => {
    try {
      await purgeExpiredAnalyticsData();
    } catch (error) {
      logger.error({ err: error }, "Analytics retention cleanup failed");
    }
  };
  void run();
  const timer = setInterval(() => void run(), 24 * 60 * 60 * 1000);
  timer.unref();
}
