import { integer, pgTable, timestamp, unique, uuid, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { dutaMembers } from "./duta-members";

// Separate simulation-only table: these rows must never be treated as settled payments.
export const dutaSimSubscriptions = pgTable("duta_sim_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => dutaMembers.userId),
  period: integer("period").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
}, (t) => [unique("duta_sim_user_period").on(t.userId, t.period)]);

export const insertDutaSimSubscriptionSchema = createInsertSchema(dutaSimSubscriptions).omit({ id: true });
export type InsertDutaSimSubscription = z.infer<typeof insertDutaSimSubscriptionSchema>;
export type DutaSimSubscription = typeof dutaSimSubscriptions.$inferSelect;
