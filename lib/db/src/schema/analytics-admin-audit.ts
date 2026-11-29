import { date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const analyticsAdminAudit = pgTable("analytics_admin_audit", {
  id: uuid("id").primaryKey().defaultRandom(),
  adminUserId: text("admin_user_id").notNull(),
  action: text("action").notNull(),
  dataset: text("dataset"),
  fromDate: date("from_date", { mode: "string" }),
  toDate: date("to_date", { mode: "string" }),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("analytics_admin_audit_occurred_idx").on(table.occurredAt)]);

export const insertAnalyticsAdminAuditSchema = createInsertSchema(analyticsAdminAudit).omit({ id: true, occurredAt: true });
export type InsertAnalyticsAdminAudit = z.infer<typeof insertAnalyticsAdminAuditSchema>;
export type AnalyticsAdminAudit = typeof analyticsAdminAudit.$inferSelect;
