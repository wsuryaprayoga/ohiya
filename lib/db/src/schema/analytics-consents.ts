import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const analyticsConsents = pgTable("analytics_consents", {
  userId: text("user_id").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  enabledAt: timestamp("enabled_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  noticeVersion: text("notice_version"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertAnalyticsConsentSchema = createInsertSchema(analyticsConsents);
export type InsertAnalyticsConsent = z.infer<typeof insertAnalyticsConsentSchema>;
export type AnalyticsConsent = typeof analyticsConsents.$inferSelect;
