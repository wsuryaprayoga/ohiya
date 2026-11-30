import { boolean, date, integer, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

// Only explicitly consented aggregates are stored here. Never drink entries.
export const familyProfiles = pgTable("family_profiles", {
  userId: text("user_id").primaryKey(),
  username: text("username").unique(),
  sharingEnabled: boolean("sharing_enabled").notNull().default(false),
  consentToken: uuid("consent_token"),
  revision: integer("revision").notNull().default(0),
  syncedAt: timestamp("synced_at", { withTimezone: true }),
});
export const familyConnections = pgTable("family_connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  lowUserId: text("low_user_id").notNull().references(() => familyProfiles.userId),
  highUserId: text("high_user_id").notNull().references(() => familyProfiles.userId),
  requesterId: text("requester_id").notNull(),
  status: text("status", { enum: ["pending", "accepted"] }).notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("family_connection_pair").on(t.lowUserId, t.highUserId)]);
export const familyDays = pgTable("family_days", {
  userId: text("user_id").notNull().references(() => familyProfiles.userId),
  date: date("date", { mode: "string" }).notNull(),
  totalMl: integer("total_ml").notNull(),
  targetMl: integer("target_ml").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.date] })]);
export const familyReminders = pgTable("family_reminders", {
  id: uuid("id").primaryKey().defaultRandom(),
  connectionId: uuid("connection_id").notNull().references(() => familyConnections.id, { onDelete: "cascade" }),
  senderId: text("sender_id").notNull().references(() => familyProfiles.userId),
  recipientId: text("recipient_id").notNull().references(() => familyProfiles.userId),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  read: boolean("read").notNull().default(false),
});
// Short-lived abuse counters survive cancelled requests and consent revocation.
// No content or drink data; removed after 24 hours during family operations.
export const familyActionEvents = pgTable("family_action_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => familyProfiles.userId),
  peerId: text("peer_id").notNull(),
  kind: text("kind", { enum: ["request", "remind"] }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertFamilyProfileSchema = createInsertSchema(familyProfiles);
export const insertFamilyConnectionSchema = createInsertSchema(familyConnections).omit({ id: true, createdAt: true });
export const insertFamilyDaySchema = createInsertSchema(familyDays);
export const insertFamilyReminderSchema = createInsertSchema(familyReminders).omit({ id: true, createdAt: true });
export const insertFamilyActionEventSchema = createInsertSchema(familyActionEvents).omit({ id: true, createdAt: true });
export type FamilyProfile = typeof familyProfiles.$inferSelect;
export type FamilyConnectionRow = typeof familyConnections.$inferSelect;
export type FamilyDayRow = typeof familyDays.$inferSelect;
export type FamilyReminderRow = typeof familyReminders.$inferSelect;
