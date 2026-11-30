import { integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { dutaMembers } from "./duta-members";

// Simulation ledger only. No real bank account numbers or settled payments.
export const dutaSimWithdrawals = pgTable("duta_sim_withdrawals", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => dutaMembers.userId),
  requestId: uuid("request_id").notNull(),
  amountIdr: integer("amount_idr").notNull(),
  bank: text("bank").notNull(),
  accountLast4: text("account_last4").notNull(),
  status: text("status", { enum: ["processing", "succeeded", "failed"] }).notNull().default("processing"),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("duta_withdrawal_request").on(t.userId, t.requestId)]);
export const insertDutaSimWithdrawalSchema = createInsertSchema(dutaSimWithdrawals).omit({ id: true, requestedAt: true, updatedAt: true });
export type DutaSimWithdrawal = typeof dutaSimWithdrawals.$inferSelect;
