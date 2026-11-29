import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { analyticsConsents } from "./analytics-consents";

export const analyticsSubjects = pgTable("analytics_subjects", {
  subjectId: uuid("subject_id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().unique().references(() => analyticsConsents.userId, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAnalyticsSubjectSchema = createInsertSchema(analyticsSubjects).omit({ subjectId: true, createdAt: true });
export type InsertAnalyticsSubject = z.infer<typeof insertAnalyticsSubjectSchema>;
export type AnalyticsSubject = typeof analyticsSubjects.$inferSelect;
