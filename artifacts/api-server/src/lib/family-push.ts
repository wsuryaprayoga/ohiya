import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import {
  db, familyConnections, familyProfiles, familyPushDevices, familyPushReceipts,
  familyReminders,
} from "@workspace/db";
import { DomainError } from "./domain-error";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";
const EXPO_TOKEN_PATTERN = /^(Expo|Exponent)PushToken\[[A-Za-z0-9._-]+\]$/;

type ExpoTicket = { status?: string; id?: string; details?: { error?: string }; message?: string };
type ExpoSendResult = { accepted: Array<{ token: string; ticketId: string }>; invalid: string[]; failure?: string };

async function expoRequest(url: string, body: unknown) {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new DomainError(503, "Layanan push belum dapat dihubungi. Nudge tidak dikirim ke perangkat.");
  }
  if (!response.ok) throw new DomainError(503, "Layanan push menolak pengiriman. Nudge tidak dikirim ke perangkat.");
  try { return await response.json() as { data?: unknown; errors?: unknown }; }
  catch { throw new DomainError(503, "Respons layanan push tidak valid. Nudge tidak dikirim ke perangkat."); }
}

async function sendExpoPush(tokens: string[]): Promise<ExpoSendResult> {
  const messages = tokens.map((to) => ({
    to,
    title: "Pengingat Keluarga Ohiya",
    body: "Ada pengingat minum baru dari koneksi Keluarga.",
    sound: "default",
    priority: "high",
    channelId: "family-nudges",
    ttl: 60 * 60,
    data: { type: "family-nudge" },
  }));
  const response = await expoRequest(EXPO_PUSH_URL, messages.length === 1 ? messages[0] : messages);
  const tickets = Array.isArray(response.data) ? response.data as ExpoTicket[] : [response.data as ExpoTicket];
  const accepted: ExpoSendResult["accepted"] = [];
  const invalid: string[] = [];
  let failure: string | undefined;
  tickets.forEach((ticket, index) => {
    const token = tokens[index];
    if (!token || !ticket) { failure = "Layanan push tidak mengonfirmasi semua perangkat."; return; }
    if (ticket.status === "ok" && typeof ticket.id === "string") accepted.push({ token, ticketId: ticket.id });
    else if (ticket.details?.error === "DeviceNotRegistered") invalid.push(token);
    else failure = ticket.details?.error === "InvalidCredentials"
      ? "Kredensial push Android/iOS belum siap. Nudge tidak dikirim ke perangkat."
      : "Layanan push belum mengonfirmasi pengiriman. Nudge tidak dikirim ke perangkat.";
  });
  return { accepted, invalid, failure };
}

export async function setFamilyPushDevice(userId: string, enabled: boolean, expoPushToken?: string) {
  if (enabled && (!expoPushToken || expoPushToken.length > 256 || !EXPO_TOKEN_PATTERN.test(expoPushToken))) {
    throw new DomainError(400, "Token push perangkat tidak valid.");
  }
  if (enabled) {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('ohiya-family-v1'))`);
      await tx.insert(familyProfiles).values({ userId }).onConflictDoNothing();
      const [profile] = await tx.select().from(familyProfiles).where(eq(familyProfiles.userId, userId));
      if (!profile.sharingEnabled) throw new DomainError(403, "Aktifkan berbagi Keluarga sebelum menerima nudge.");
      const [existing] = await tx.select({ userId: familyPushDevices.userId }).from(familyPushDevices)
        .where(eq(familyPushDevices.expoPushToken, expoPushToken!));
      const [deviceCount] = await tx.select({ value: count() }).from(familyPushDevices)
        .where(eq(familyPushDevices.userId, userId));
      if (!existing && Number(deviceCount?.value ?? 0) >= 5) throw new DomainError(429, "Batas lima perangkat notifikasi tercapai.");
      await tx.insert(familyPushDevices).values({ userId, expoPushToken: expoPushToken! })
        .onConflictDoUpdate({ target: familyPushDevices.expoPushToken, set: { userId, createdAt: new Date() } });
    });
  } else {
    // Used by the explicit off switch and immediately before sign-out.
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('ohiya-family-v1'))`);
      const [profile] = await tx.select({ userId: familyProfiles.userId }).from(familyProfiles).where(eq(familyProfiles.userId, userId));
      if (!profile) return;
      const devices = await tx.select({ expoPushToken: familyPushDevices.expoPushToken }).from(familyPushDevices)
        .where(eq(familyPushDevices.userId, userId));
      if (devices.length) {
        const tokens = devices.map((item) => item.expoPushToken);
        await tx.delete(familyPushReceipts).where(inArray(familyPushReceipts.expoPushToken, tokens));
        await tx.delete(familyPushDevices).where(inArray(familyPushDevices.expoPushToken, tokens));
      }
    });
  }
  const [profile] = await db.select({ userId: familyPushDevices.userId }).from(familyPushDevices)
    .where(eq(familyPushDevices.userId, userId)).limit(1);
  return { pushEnabled: Boolean(profile) };
}

export async function removeFamilyPushDevices(userId: string) {
  await setFamilyPushDevice(userId, false);
}

/** Dispatch only after the reminder/abuse counter transaction committed. */
export async function deliverFamilyNudge(senderId: string, reminderId: string) {
  // Same lock as connection/consent/token changes: a queued send cannot overtake revocation.
  // The bounded Expo timeout limits time holding the lock. No background send retries.
  const result = await db.transaction(async (tx) => {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('ohiya-family-v1'))`);
  const [reminder] = await tx.select().from(familyReminders).where(and(
    eq(familyReminders.id, reminderId), eq(familyReminders.senderId, senderId),
  ));
  if (!reminder) throw new DomainError(404, "Nudge tidak tersedia.");
  const [connection] = await tx.select().from(familyConnections).where(eq(familyConnections.id, reminder.connectionId));
  const [sender] = await tx.select({ sharingEnabled: familyProfiles.sharingEnabled }).from(familyProfiles)
    .where(eq(familyProfiles.userId, senderId));
  const [recipient] = await tx.select({ sharingEnabled: familyProfiles.sharingEnabled }).from(familyProfiles)
    .where(eq(familyProfiles.userId, reminder.recipientId));
  if (!connection || connection.status !== "accepted" || !sender?.sharingEnabled || !recipient?.sharingEnabled) {
    await tx.delete(familyReminders).where(eq(familyReminders.id, reminderId));
    throw new DomainError(403, "Koneksi atau persetujuan berubah. Nudge tidak dikirim.");
  }
  const devices = await tx.select({ token: familyPushDevices.expoPushToken }).from(familyPushDevices)
    .where(eq(familyPushDevices.userId, reminder.recipientId));
  if (!devices.length) {
    await tx.delete(familyReminders).where(eq(familyReminders.id, reminderId));
    throw new DomainError(409, "Penerima belum mengaktifkan notifikasi di perangkat. Nudge tidak dikirim.");
  }
  const result = await sendExpoPush(devices.map((device) => device.token));
  if (result.invalid.length) await tx.delete(familyPushDevices).where(inArray(familyPushDevices.expoPushToken, result.invalid));
  if (result.accepted.length) {
      await tx.insert(familyPushReceipts).values(result.accepted.map((ticket) => ({
        ticketId: ticket.ticketId, expoPushToken: ticket.token, reminderId,
      }))).onConflictDoNothing();
      if (result.failure) await tx.update(familyReminders).set({ pushStatus: "failed" })
        .where(eq(familyReminders.id, reminderId));
    return { status: result.failure ? "partial" as const : "queued" as const, failure: undefined };
  }
  await tx.update(familyReminders).set({ pushStatus: "failed" }).where(eq(familyReminders.id, reminderId));
  return { status: "failed" as const, failure: result.failure ?? "Tidak ada perangkat yang menerima nudge. Periksa pengaturan push." };
  });
  if (result.failure) throw new DomainError(503, result.failure);
  return result;
}

/** Expo receipts arrive asynchronously; prune revoked/uninstalled devices without logging their tokens. */
export async function checkFamilyPushReceipts(now = new Date()) {
  await db.delete(familyPushReceipts).where(lt(familyPushReceipts.createdAt, new Date(now.getTime() - 24 * 60 * 60_000)));
  const candidates = await db.select().from(familyPushReceipts).where(and(
    lt(familyPushReceipts.createdAt, new Date(now.getTime() - 15 * 60_000)),
    gte(familyPushReceipts.createdAt, new Date(now.getTime() - 24 * 60 * 60_000)),
  )).limit(100);
  if (!candidates.length) return;
  let response: { data?: Record<string, ExpoTicket> };
  try { response = await expoRequest(EXPO_RECEIPTS_URL, { ids: candidates.map((item) => item.ticketId) }) as { data?: Record<string, ExpoTicket> }; }
  catch { return; }
  for (const item of candidates) {
    const receipt = response.data?.[item.ticketId];
    if (!receipt) continue;
    if (receipt.status === "error") {
      if (receipt.details?.error === "DeviceNotRegistered") {
        await db.delete(familyPushDevices).where(eq(familyPushDevices.expoPushToken, item.expoPushToken));
      }
      if (item.reminderId) await db.update(familyReminders).set({ pushStatus: "failed" })
        .where(eq(familyReminders.id, item.reminderId));
    }
    await db.delete(familyPushReceipts).where(eq(familyPushReceipts.ticketId, item.ticketId));
  }
}
