import { date, pgTable, text, timestamp, type AnyPgColumn } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const dutaMembers = pgTable("duta_members", {
  userId: text("user_id").primaryKey(),
  referralCode: text("referral_code").notNull().unique(),
  sponsorId: text("sponsor_id").references((): AnyPgColumn => dutaMembers.userId),
  joinedAt: timestamp("joined_at", { withTimezone: true }),
  activityConsentAt: timestamp("activity_consent_at", { withTimezone: true }),
  lastLoggedDate: date("last_logged_date", { mode: "string" }),
});

export const insertDutaMemberSchema = createInsertSchema(dutaMembers);
export type InsertDutaMember = z.infer<typeof insertDutaMemberSchema>;
export type DutaMember = typeof dutaMembers.$inferSelect;
