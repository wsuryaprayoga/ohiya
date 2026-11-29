import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const analyticsConsentHistory = pgTable("analytics_consent_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  action: text("action").notNull(),
  noticeVersion: text("notice_version"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAnalyticsConsentHistorySchema = createInsertSchema(analyticsConsentHistory).omit({ id: true, occurredAt: true });
export type InsertAnalyticsConsentHistory = z.infer<typeof insertAnalyticsConsentHistorySchema>;
export type AnalyticsConsentHistory = typeof analyticsConsentHistory.$inferSelect;
