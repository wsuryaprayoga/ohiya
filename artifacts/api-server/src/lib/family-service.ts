import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, lt, or, sql } from "drizzle-orm";
import { db, familyProfiles, familyConnections, familyDays, familyReminders, familyActionEvents, familyPushDevices, familyPushReceipts, type FamilyProfile } from "@workspace/db";
import type { FamilyActionInput, FamilyProgressInput } from "@workspace/api-zod";
import { DomainError } from "./domain-error";
import { FAMILY_CONNECTION_SHARE_CONSENT_VERSION, FAMILY_LAST_DRINK_CONSENT_VERSION, FAMILY_RETENTION_DAYS, familyDateBounds, familyPair, normalizedUsername, USERNAME_PATTERN, validFamilyDays } from "./family-rules";
import { deliverFamilyNudge } from "./family-push";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Serialize connection/consent changes and snapshot reads for revocation safety.
 * A transaction-scoped lock also works across multiple API replicas. */
async function lock(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('ohiya-family-v1'))`);
}
async function ensureProfile(tx: Tx, userId: string): Promise<FamilyProfile> {
  await tx.insert(familyProfiles).values({ userId }).onConflictDoNothing();
  const [profile] = await tx.select().from(familyProfiles).where(eq(familyProfiles.userId, userId));
  return profile;
}
function ownConnections(userId: string) {
  return or(eq(familyConnections.lowUserId, userId), eq(familyConnections.highUserId, userId))!;
}
async function cleanup(tx: Tx) {
  const { start } = familyDateBounds();
  await tx.delete(familyDays).where(lt(familyDays.date, start));
  await tx.delete(familyReminders).where(lt(familyReminders.createdAt, new Date(Date.now() - 14 * 86400000)));
  await tx.delete(familyActionEvents).where(lt(familyActionEvents.createdAt, new Date(Date.now() - 86400000)));
  await tx.delete(familyPushReceipts).where(lt(familyPushReceipts.createdAt, new Date(Date.now() - 86400000)));
}
async function clearUnneededLastDrinkTimes(tx: Tx) {
  await tx.execute(sql`
    update family_days as d set last_drink_at = null
    where d.last_drink_at is not null and not exists (
      select 1 from family_profiles as owner
      join family_connections as c on (c.low_user_id = owner.user_id or c.high_user_id = owner.user_id)
      join family_profiles as peer on peer.user_id =
        case when c.low_user_id = owner.user_id then c.high_user_id else c.low_user_id end
      where owner.user_id = d.user_id and c.status = 'accepted'
        and (
          (c.low_consent_version = ${FAMILY_CONNECTION_SHARE_CONSENT_VERSION}
            and c.high_consent_version = ${FAMILY_CONNECTION_SHARE_CONSENT_VERSION})
          or (c.low_consent_version = 0 and c.high_consent_version = 0
            and owner.sharing_enabled and peer.sharing_enabled
            and owner.last_drink_consent_version = ${FAMILY_LAST_DRINK_CONSENT_VERSION}
            and peer.last_drink_consent_version = ${FAMILY_LAST_DRINK_CONSENT_VERSION})
        )
    )
  `);
}
export async function purgeExpiredFamilyData() {
  await db.transaction(async (tx) => { await lock(tx); await cleanup(tx); });
}
async function enforceActionLimit(tx: Tx, userId: string, peerId: string, kind: "request" | "remind") {
  const recent = await tx.select().from(familyActionEvents).where(and(
    eq(familyActionEvents.userId, userId), eq(familyActionEvents.kind, kind),
    gte(familyActionEvents.createdAt, new Date(Date.now() - 3600000)),
  ));
  if (recent.length >= 10 || recent.some((r) => r.peerId === peerId)) {
    throw new DomainError(429, kind === "remind" ?
      "Pengingat ke orang yang sama dibatasi sekali per jam; maksimal 10 per jam." :
      "Permintaan ke orang yang sama dibatasi sekali per jam; maksimal 10 per jam.");
  }
  const [event] = await tx.insert(familyActionEvents).values({ userId, peerId, kind }).returning({ id: familyActionEvents.id });
  return event.id;
}
async function clearUnneededDays(tx: Tx, userId: string) {
  const self = await ensureProfile(tx, userId);
  const links = await tx.select().from(familyConnections).where(and(
    ownConnections(userId), eq(familyConnections.status, "accepted"),
  ));
  const peerIds = links.map((link) => link.lowUserId === userId ? link.highUserId : link.lowUserId);
  const peers = peerIds.length
    ? await tx.select().from(familyProfiles).where(inArray(familyProfiles.userId, peerIds))
    : [];
  const hasSharingPeer = links.some((link) => {
    const peer = peers.find((candidate) => candidate.userId === (link.lowUserId === userId ? link.highUserId : link.lowUserId));
    return Boolean(peer && connectionSharesSummary(link, self, peer));
  });
  if (!hasSharingPeer) {
    await tx.delete(familyDays).where(eq(familyDays.userId, userId));
    // Invalidate any snapshot that was queued before disconnect.
    await tx.update(familyProfiles).set({ syncedAt: null, consentToken: randomUUID(), revision: 0 })
      .where(eq(familyProfiles.userId, userId));
  }
}
function ownPairConsent(link: typeof familyConnections.$inferSelect, userId: string) {
  return (link.lowUserId === userId ? link.lowConsentVersion : link.highConsentVersion) === FAMILY_CONNECTION_SHARE_CONSENT_VERSION;
}
function peerPairConsent(link: typeof familyConnections.$inferSelect, userId: string) {
  return (link.lowUserId === userId ? link.highConsentVersion : link.lowConsentVersion) === FAMILY_CONNECTION_SHARE_CONSENT_VERSION;
}
function connectionSharesSummary(link: typeof familyConnections.$inferSelect, self: FamilyProfile, peer: FamilyProfile) {
  const pairConsent = link.lowConsentVersion === FAMILY_CONNECTION_SHARE_CONSENT_VERSION &&
    link.highConsentVersion === FAMILY_CONNECTION_SHARE_CONSENT_VERSION;
  const legacyConsent = link.lowConsentVersion === 0 && link.highConsentVersion === 0 &&
    self.sharingEnabled && peer.sharingEnabled;
  return link.status === "accepted" && (pairConsent || legacyConsent);
}
function connectionSharesLastDrink(link: typeof familyConnections.$inferSelect, self: FamilyProfile, peer: FamilyProfile) {
  const pairConsent = link.lowConsentVersion === FAMILY_CONNECTION_SHARE_CONSENT_VERSION &&
    link.highConsentVersion === FAMILY_CONNECTION_SHARE_CONSENT_VERSION;
  const legacyConsent = link.lowConsentVersion === 0 && link.highConsentVersion === 0 &&
    self.sharingEnabled && peer.sharingEnabled &&
    self.lastDrinkConsentVersion === FAMILY_LAST_DRINK_CONSENT_VERSION &&
    peer.lastDrinkConsentVersion === FAMILY_LAST_DRINK_CONSENT_VERSION;
  return connectionSharesSummary(link, self, peer) && (pairConsent || legacyConsent);
}
async function rotateSnapshots(tx: Tx, userIds: string[]) {
  const uniqueIds = [...new Set(userIds)];
  if (!uniqueIds.length) return;
  await tx.update(familyProfiles).set({ consentToken: randomUUID(), revision: 0, syncedAt: null })
    .where(inArray(familyProfiles.userId, uniqueIds));
}
async function dashboard(tx: Tx, userId: string) {
  const self = await ensureProfile(tx, userId);
  const links = await tx.select().from(familyConnections).where(ownConnections(userId)).orderBy(desc(familyConnections.createdAt));
  const peerIds = links.map((c) => c.lowUserId === userId ? c.highUserId : c.lowUserId);
  const profiles = peerIds.length ? await tx.select().from(familyProfiles).where(inArray(familyProfiles.userId, peerIds)) : [];
  const pushOwnerIds = [...new Set([userId, ...peerIds])];
  const pushDevices = pushOwnerIds.length
    ? await tx.select({ userId: familyPushDevices.userId }).from(familyPushDevices).where(inArray(familyPushDevices.userId, pushOwnerIds))
    : [];
  const pushEnabledIds = new Set(pushDevices.map((d) => d.userId));
  const shareByLink = new Map(links.map((link) => {
    const peerId = link.lowUserId === userId ? link.highUserId : link.lowUserId;
    const peer = profiles.find((candidate) => candidate.userId === peerId);
    return [link.id, peer ? {
      summary: connectionSharesSummary(link, self, peer),
      lastDrink: connectionSharesLastDrink(link, self, peer),
    } : { summary: false, lastDrink: false }] as const;
  }));
  const visibleIds = links.filter((link) => shareByLink.get(link.id)?.summary)
    .map((link) => link.lowUserId === userId ? link.highUserId : link.lowUserId);
  const daily = visibleIds.length ? await tx.select().from(familyDays)
    .where(and(inArray(familyDays.userId, visibleIds), gte(familyDays.date, familyDateBounds().start))) : [];
  const received = await tx.select().from(familyReminders).where(eq(familyReminders.recipientId, userId))
    .orderBy(desc(familyReminders.createdAt)).limit(50);
  return {
    username: self.username, sharingEnabled: visibleIds.length > 0,
    sharingLastDrinkTime: [...shareByLink.values()].some((share) => share.lastDrink), pushEnabled: pushEnabledIds.has(userId),
    consentToken: self.consentToken,
    revision: self.revision, serverTime: new Date().toISOString(), retentionDays: FAMILY_RETENTION_DAYS,
    connections: links.map((c) => {
      const peer = profiles.find((p) => p.userId === (c.lowUserId === userId ? c.highUserId : c.lowUserId))!;
      const visible = Boolean(shareByLink.get(c.id)?.summary);
      const showLastDrink = Boolean(shareByLink.get(c.id)?.lastDrink);
      return {
        id: c.id, username: peer.username!, direction: c.requesterId === userId ? "outgoing" : "incoming",
        status: c.status,
        mySharingConsent: ownPairConsent(c, userId),
        peerSharingConsent: peerPairConsent(c, userId),
        sharingEnabled: visible,
        sharingLastDrinkTime: showLastDrink,
        pushEnabled: c.status === "accepted" && pushEnabledIds.has(peer.userId),
        days: visible ? daily.filter((d) => d.userId === peer.userId).map(({ date, totalMl, targetMl, lastDrinkAt }) => ({
          date, totalMl, targetMl, lastDrinkAt: showLastDrink ? lastDrinkAt?.toISOString() ?? null : null,
        })) : [],
        syncedAt: visible ? peer.syncedAt?.toISOString() ?? null : null,
      };
    }),
    reminders: received.filter((r) => links.some((c) => c.id === r.connectionId && c.status === "accepted"))
      .map((r) => ({
        id: r.id, username: profiles.find((p) => p.userId === r.senderId)!.username!,
        createdAt: r.createdAt.toISOString(), read: r.read, pushStatus: r.pushStatus,
      })),
  };
}
export async function getFamilyDashboard(userId: string) {
  return db.transaction(async (tx) => { await lock(tx); await cleanup(tx); return dashboard(tx, userId); });
}
export async function searchFamilyUsername(userId: string, username: string) {
  const normalized = normalizedUsername(username);
  if (!USERNAME_PATTERN.test(normalized)) throw new DomainError(400, "Username memakai 3–24 huruf kecil, angka, atau garis bawah.");
  const [peer] = await db.select({ username: familyProfiles.username, userId: familyProfiles.userId }).from(familyProfiles)
    .where(eq(familyProfiles.username, normalized)).limit(1);
  return { username: peer && peer.userId !== userId ? peer.username : null };
}
export async function performFamilyAction(userId: string, data: FamilyActionInput) {
  const outcome = await db.transaction(async (tx) => {
    await lock(tx);
    await cleanup(tx);
    const self = await ensureProfile(tx, userId);
    let nudge: { id: string; eventId: string } | null = null;
    if (data.action === "set_profile") {
      const username = normalizedUsername(data.username ?? "");
      if (!USERNAME_PATTERN.test(username)) throw new DomainError(400, "Gunakan username 3–24 huruf kecil, angka, atau garis bawah.");
      const [used] = await tx.select().from(familyProfiles).where(eq(familyProfiles.username, username));
      if (used && used.userId !== userId) throw new DomainError(409, "Username sudah digunakan.");
      await tx.update(familyProfiles).set({ username }).where(eq(familyProfiles.userId, userId));
    } else if (data.action === "request") {
      if (data.consentAcknowledged !== true)
        throw new DomainError(400, "Setujui berbagi ringkasan dan jam minum terakhir hanya dengan koneksi ini.");
      if (!self.username) throw new DomainError(400, "Atur username terlebih dahulu.");
      const username = normalizedUsername(data.username ?? "");
      if (!USERNAME_PATTERN.test(username)) throw new DomainError(400, "Username tidak valid.");
      const [peer] = await tx.select().from(familyProfiles).where(eq(familyProfiles.username, username));
      if (!peer) throw new DomainError(404, "Username tidak ditemukan.");
      if (peer.userId === userId) throw new DomainError(400, "Tidak dapat terhubung dengan diri sendiri.");
      const [lowUserId, highUserId] = familyPair(userId, peer.userId);
      const [existing] = await tx.select().from(familyConnections)
        .where(and(eq(familyConnections.lowUserId, lowUserId), eq(familyConnections.highUserId, highUserId)));
      if (existing) throw new DomainError(409, existing.status === "accepted" ? "Sudah terhubung." :
        existing.requesterId === userId ? "Permintaan sudah terkirim." : "Ada permintaan masuk. Terima melalui daftar permintaan.");
      const own = await tx.select().from(familyConnections).where(ownConnections(userId));
      const peers = await tx.select({ id: familyConnections.id }).from(familyConnections).where(ownConnections(peer.userId));
      if (own.length >= 50 || peers.length >= 50)
        throw new DomainError(429, "Batas koneksi atau permintaan tercapai. Coba nanti.");
      await enforceActionLimit(tx, userId, peer.userId, "request");
      await tx.insert(familyConnections).values({
        lowUserId, highUserId, requesterId: userId,
        lowConsentVersion: userId === lowUserId ? FAMILY_CONNECTION_SHARE_CONSENT_VERSION : 0,
        highConsentVersion: userId === highUserId ? FAMILY_CONNECTION_SHARE_CONSENT_VERSION : 0,
      });
    } else if (data.action === "read_reminders") {
      await tx.update(familyReminders).set({ read: true }).where(eq(familyReminders.recipientId, userId));
    } else {
      if (!data.connectionId) throw new DomainError(400, "Pilih koneksi.");
      const [link] = await tx.select().from(familyConnections).where(eq(familyConnections.id, data.connectionId));
      if (!link) throw new DomainError(404, "Koneksi tidak ditemukan.");
      if (link.lowUserId !== userId && link.highUserId !== userId) throw new DomainError(403, "Tidak memiliki akses koneksi.");
      const peerId = link.lowUserId === userId ? link.highUserId : link.lowUserId;
      if (data.action === "accept" || data.action === "reject") {
        if (link.status !== "pending" || link.requesterId === userId) throw new DomainError(409, "Permintaan ini tidak dapat ditanggapi.");
        if (data.action === "accept") {
          if (data.consentAcknowledged !== true)
            throw new DomainError(400, "Setujui berbagi ringkasan dan jam minum terakhir hanya dengan koneksi ini.");
          await tx.update(familyConnections).set({
            status: "accepted",
            ...(userId === link.lowUserId
              ? { lowConsentVersion: FAMILY_CONNECTION_SHARE_CONSENT_VERSION }
              : { highConsentVersion: FAMILY_CONNECTION_SHARE_CONSENT_VERSION }),
          }).where(eq(familyConnections.id, link.id));
          await rotateSnapshots(tx, [userId, peerId]);
        } else await tx.delete(familyConnections).where(eq(familyConnections.id, link.id));
      } else if (data.action === "set_connection_consent") {
        if (link.status !== "accepted") throw new DomainError(409, "Persetujuan hanya dapat diperbarui untuk koneksi yang diterima.");
        if (typeof data.enabled !== "boolean" || (data.enabled && data.consentAcknowledged !== true))
          throw new DomainError(400, "Konfirmasi berbagi ringkasan dan jam terakhir untuk koneksi ini.");
        await tx.update(familyConnections).set({
          ...(userId === link.lowUserId
            ? { lowConsentVersion: data.enabled ? FAMILY_CONNECTION_SHARE_CONSENT_VERSION : -1 }
            : { highConsentVersion: data.enabled ? FAMILY_CONNECTION_SHARE_CONSENT_VERSION : -1 }),
        }).where(eq(familyConnections.id, link.id));
        await rotateSnapshots(tx, [userId, peerId]);
        await clearUnneededDays(tx, userId);
        await clearUnneededDays(tx, peerId);
      } else if (data.action === "cancel") {
        if (link.status !== "pending" || link.requesterId !== userId) throw new DomainError(403, "Hanya pengirim dapat membatalkan permintaan.");
        await tx.delete(familyConnections).where(eq(familyConnections.id, link.id));
      } else if (data.action === "disconnect") {
        if (link.status !== "accepted") throw new DomainError(409, "Koneksi belum diterima.");
        await tx.delete(familyConnections).where(eq(familyConnections.id, link.id));
        await rotateSnapshots(tx, [userId, peerId]);
        await clearUnneededDays(tx, userId);
        await clearUnneededDays(tx, peerId);
      } else if (data.action === "remind") {
        if (link.status !== "accepted") throw new DomainError(403, "Pengingat hanya untuk koneksi yang diterima.");
        const [device] = await tx.select({ token: familyPushDevices.expoPushToken }).from(familyPushDevices)
          .where(eq(familyPushDevices.userId, peerId)).limit(1);
        if (!device) throw new DomainError(409, "Penerima belum mengaktifkan notifikasi di perangkat. Nudge tidak dikirim.");
        const eventId = await enforceActionLimit(tx, userId, peerId, "remind");
        const [created] = await tx.insert(familyReminders)
          .values({ connectionId: link.id, senderId: userId, recipientId: peerId })
          .returning({ id: familyReminders.id });
        nudge = { id: created.id, eventId };
      }
    }
    if (["set_connection_consent", "disconnect", "accept"].includes(data.action)) {
      await clearUnneededLastDrinkTimes(tx);
    }
    return { dashboard: await dashboard(tx, userId), nudge };
  });
  if (outcome.nudge) {
    try {
      await deliverFamilyNudge(userId, outcome.nudge.id);
    } catch (error) {
      await db.update(familyReminders).set({ pushStatus: "failed" })
        .where(eq(familyReminders.id, outcome.nudge.id));
      if (error instanceof DomainError && error.status === 409)
        await db.delete(familyActionEvents).where(eq(familyActionEvents.id, outcome.nudge.eventId));
      throw error;
    }
    return getFamilyDashboard(userId);
  }
  return outcome.dashboard;
}
export async function syncFamilyProgress(userId: string, data: FamilyProgressInput) {
  if (!validFamilyDays(data.days)) throw new DomainError(400, "Kirim maksimal 14 tanggal unik dalam rentang dua minggu terakhir.");
  await db.transaction(async (tx) => {
    await lock(tx);
    const self = await ensureProfile(tx, userId);
    if (self.consentToken !== data.consentToken)
      throw new DomainError(403, "Persetujuan berbagi telah berubah. Muat ulang halaman Keluarga.");
    if (self.revision !== data.revision) throw new DomainError(409, "Ringkasan lebih baru tersedia. Muat ulang sebelum sinkronisasi.");
    const acceptedLinks = await tx.select().from(familyConnections)
      .where(and(ownConnections(userId), eq(familyConnections.status, "accepted")));
    const peerIds = acceptedLinks.map((c) => c.lowUserId === userId ? c.highUserId : c.lowUserId);
    const peers = peerIds.length ? await tx.select().from(familyProfiles).where(inArray(familyProfiles.userId, peerIds)) : [];
    const summaryLinks = acceptedLinks.filter((link) => {
      const peer = peers.find((candidate) => candidate.userId === (link.lowUserId === userId ? link.highUserId : link.lowUserId));
      return Boolean(peer && connectionSharesSummary(link, self, peer));
    });
    if (!summaryLinks.length) throw new DomainError(403, "Belum ada koneksi yang menyetujui berbagi progres.");
    const publishTime = summaryLinks.some((link) => {
      const peer = peers.find((candidate) => candidate.userId === (link.lowUserId === userId ? link.highUserId : link.lowUserId));
      return Boolean(peer && connectionSharesLastDrink(link, self, peer));
    });
    if (!publishTime && data.days.some((d) => d.lastDrinkAt != null))
      throw new DomainError(403, "Waktu minum terakhir memerlukan persetujuan baru dari kedua pihak.");
    await cleanup(tx);
    await tx.delete(familyDays).where(eq(familyDays.userId, userId));
    if (data.days.length) await tx.insert(familyDays).values(data.days.map((d) => ({
      ...d, lastDrinkAt: publishTime ? (d.lastDrinkAt instanceof Date ? d.lastDrinkAt : d.lastDrinkAt ? new Date(d.lastDrinkAt) : null) : null,
      userId,
    })));
    await tx.update(familyProfiles).set({ revision: self.revision + 1, syncedAt: new Date() }).where(eq(familyProfiles.userId, userId));
  });
}
