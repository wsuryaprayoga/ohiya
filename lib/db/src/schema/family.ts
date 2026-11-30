import { boolean, date, integer, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

// Only explicitly consented aggregates are stored here. Never drink entries.
export const familyProfiles = pgTable("family_profiles", {
  userId: text("user_id").primaryKey(),
  username: text("username").unique(),
  sharingEnabled: boolean("sharing_enabled").notNull().default(false),
  lastDrinkConsentVersion: integer("last_drink_consent_version").notNull().default(0),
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
  // 0 is legacy/unset, 1 is consent, -1 is an explicit revocation for this pair.
  lowConsentVersion: integer("low_consent_version").notNull().default(0),
  highConsentVersion: integer("high_consent_version").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique("family_connection_pair").on(t.lowUserId, t.highUserId)]);
export const familyDays = pgTable("family_days", {
  userId: text("user_id").notNull().references(() => familyProfiles.userId),
  date: date("date", { mode: "string" }).notNull(),
  totalMl: integer("total_ml").notNull(),
  targetMl: integer("target_ml").notNull(),
  lastDrinkAt: timestamp("last_drink_at", { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.userId, t.date] })]);
export const familyReminders = pgTable("family_reminders", {
  id: uuid("id").primaryKey().defaultRandom(),
  connectionId: uuid("connection_id").notNull().references(() => familyConnections.id, { onDelete: "cascade" }),
  senderId: text("sender_id").notNull().references(() => familyProfiles.userId),
  recipientId: text("recipient_id").notNull().references(() => familyProfiles.userId),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  read: boolean("read").notNull().default(false),
  pushStatus: text("push_status", { enum: ["queued", "failed"] }).notNull().default("queued"),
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
// Expo tokens are private routing data: never include them in dashboard/API responses or logs.
export const familyPushDevices = pgTable("family_push_devices", {
  expoPushToken: text("expo_push_token").primaryKey(),
  userId: text("user_id").notNull().references(() => familyProfiles.userId, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
// Expo receipts are checked asynchronously; retain only the ticket/token association needed to prune invalid devices.
export const familyPushReceipts = pgTable("family_push_receipts", {
  ticketId: text("ticket_id").primaryKey(),
  expoPushToken: text("expo_push_token").notNull(),
  reminderId: uuid("reminder_id").references(() => familyReminders.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertFamilyProfileSchema = createInsertSchema(familyProfiles);
export const insertFamilyConnectionSchema = createInsertSchema(familyConnections).omit({ id: true, createdAt: true });
export const insertFamilyDaySchema = createInsertSchema(familyDays);
export const insertFamilyReminderSchema = createInsertSchema(familyReminders).omit({ id: true, createdAt: true });
export const insertFamilyActionEventSchema = createInsertSchema(familyActionEvents).omit({ id: true, createdAt: true });
export const insertFamilyPushDeviceSchema = createInsertSchema(familyPushDevices);
export type FamilyProfile = typeof familyProfiles.$inferSelect;
export type FamilyConnectionRow = typeof familyConnections.$inferSelect;
export type FamilyDayRow = typeof familyDays.$inferSelect;
export type FamilyReminderRow = typeof familyReminders.$inferSelect;
export type FamilyPushDeviceRow = typeof familyPushDevices.$inferSelect;
