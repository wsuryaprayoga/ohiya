import { boolean, date, index, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const analyticsEvents = pgTable("analytics_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  subjectId: uuid("subject_id").notNull(),
  eventDate: date("event_date", { mode: "string" }).notNull(),
  eventType: text("event_type").notNull(),
  platform: text("platform").notNull(),
  appVersion: text("app_version").notNull(),
  loggedCountBucket: text("logged_count_bucket"),
  goalReached: boolean("goal_reached"),
  behavior: jsonb("behavior"),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("analytics_event_subject_date_type").on(table.subjectId, table.eventDate, table.eventType),
  index("analytics_event_date_type_idx").on(table.eventDate, table.eventType),
  index("analytics_event_subject_date_idx").on(table.subjectId, table.eventDate),
]);

export const insertAnalyticsEventSchema = createInsertSchema(analyticsEvents).omit({ id: true, receivedAt: true });
export type InsertAnalyticsEvent = z.infer<typeof insertAnalyticsEventSchema>;
export type AnalyticsEvent = typeof analyticsEvents.$inferSelect;
