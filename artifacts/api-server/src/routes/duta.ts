import { randomBytes } from "node:crypto";
import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { getAuth } from "@clerk/express";
import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, dutaMembers, dutaSimSubscriptions, type DutaMember, type DutaSimSubscription } from "@workspace/db";
import {
  GetDutaDashboardQueryParams, GetDutaDashboardResponse,
  SimulateDutaSubscriptionBody, SimulateDutaSubscriptionResponse, UpdateDutaActivityBody,
} from "@workspace/api-zod";
import {
  directCommission, isActiveLogger, MONTHLY_FEE_IDR, monthSeries,
  networkCommission, nextSubscriptionEnd, validActivityDate,
} from "../lib/duta-rules";

const router: IRouter = Router();
router.use("/duta", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (!getAuth(req).userId) {
    res.status(401).json({ error: "Silakan masuk untuk membuka Duta." });
    return;
  }
  next();
});

async function ensureMember(userId: string): Promise<DutaMember> {
  // ON CONFLICT also makes parallel first-loads safe.
  await db.insert(dutaMembers).values({
    userId, referralCode: `OH${randomBytes(8).toString("hex").toUpperCase()}`,
  }).onConflictDoNothing({ target: dutaMembers.userId });
  const [member] = await db.select().from(dutaMembers).where(eq(dutaMembers.userId, userId));
  if (!member) throw new Error("Duta account unavailable");
  return member;
}

function membership(member: DutaMember, subscription: DutaSimSubscription | undefined, now: Date) {
  const active = Boolean(subscription && subscription.endsAt > now);
  return {
    referralCode: member.referralCode, joinedAt: member.joinedAt?.toISOString() ?? null,
    activeUntil: subscription?.endsAt.toISOString() ?? null, active, premiumActive: active,
    currentPeriod: subscription?.period ?? 0, simulation: true, monthlyFeeIdr: MONTHLY_FEE_IDR,
    activitySharing: member.activityConsentAt !== null,
  };
}

router.get("/duta/dashboard", async (req, res): Promise<void> => {
  const params = GetDutaDashboardQueryParams.safeParse({
    months: req.query.months === undefined ? undefined : Number(req.query.months),
  });
  if (!params.success) {
    res.status(400).json({ error: "Pilih rentang 3, 6, atau 12 bulan." }); return;
  }
  const userId = getAuth(req).userId!;
  const now = new Date();
  const member = await ensureMember(userId);
  const [latest] = await db.select().from(dutaSimSubscriptions).where(eq(dutaSimSubscriptions.userId, userId)).orderBy(desc(dutaSimSubscriptions.period)).limit(1);
  const recruits = await db.select().from(dutaMembers).where(and(eq(dutaMembers.sponsorId, userId), isNotNull(dutaMembers.joinedAt)));
  const recruitIds = recruits.map((r) => r.userId);
  const network = recruitIds.length ? await db.select().from(dutaMembers).where(and(inArray(dutaMembers.sponsorId, recruitIds), isNotNull(dutaMembers.joinedAt))) : [];
  const networkIds = network.map((r) => r.userId);
  const relatedIds = [...recruitIds, ...networkIds];
  const periods = relatedIds.length ? await db.select().from(dutaSimSubscriptions).where(inArray(dutaSimSubscriptions.userId, relatedIds)) : [];
  const directIds = new Set(recruitIds);
  const recruitCommissionIdr = periods.filter((p) => directIds.has(p.userId)).reduce((s, p) => s + directCommission(p.period), 0);
  const networkCommissionIdr = periods.filter((p) => !directIds.has(p.userId)).reduce((s, p) => s + networkCommission(p.period), 0);
  const activeRecruits = recruits.filter((r) => isActiveLogger(r.lastLoggedDate, now)).length;
  const activeNetwork = network.filter((r) => isActiveLogger(r.lastLoggedDate, now)).length;
  res.json(GetDutaDashboardResponse.parse({
    membership: membership(member, latest, now),
    recruits: recruits.length, network: network.length, activeRecruits, activeNetwork,
    activeRecruitsPercent: recruits.length ? activeRecruits / recruits.length * 100 : 0,
    activeNetworkPercent: network.length ? activeNetwork / network.length * 100 : 0,
    commissionIdr: recruitCommissionIdr + networkCommissionIdr, recruitCommissionIdr, networkCommissionIdr,
    activityWindowDays: 7,
    chart: monthSeries(params.data.months, now, recruits.map((r) => r.joinedAt!), network.map((r) => r.joinedAt!)),
  }));
});

class EnrollmentError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

router.post("/duta/subscription/simulate", async (req, res): Promise<void> => {
  const parsed = SimulateDutaSubscriptionBody.strict().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Setujui berbagi tanggal aktivitas dan konfirmasi mode simulasi." }); return;
  }
  const userId = getAuth(req).userId!;
  await ensureMember(userId);
  try {
    const result = await db.transaction(async (tx) => {
      // Serializes concurrent activations for this account; no duplicate periods/commissions.
      const [member] = await tx.select().from(dutaMembers).where(eq(dutaMembers.userId, userId)).for("update");
      const [latest] = await tx.select().from(dutaSimSubscriptions).where(eq(dutaSimSubscriptions.userId, userId)).orderBy(desc(dutaSimSubscriptions.period)).limit(1);
      const now = new Date();
      if (latest && latest.endsAt > now) throw new EnrollmentError(409, "Langganan simulasi masih aktif. Perpanjang setelah periode ini berakhir.");
      const code = parsed.data.referralCode?.trim().toUpperCase() ?? "";
      let sponsorId = member.sponsorId;
      if (member.joinedAt && code) throw new EnrollmentError(400, "Referral hanya dapat diisi saat pertama kali menjadi Duta.");
      if (!member.joinedAt && code) {
        const [sponsor] = await tx.select().from(dutaMembers).where(eq(dutaMembers.referralCode, code));
        if (!sponsor || !sponsor.joinedAt) throw new EnrollmentError(400, "Kode referral Duta tidak ditemukan.");
        if (sponsor.userId === userId) throw new EnrollmentError(400, "Tidak bisa menggunakan kode referral sendiri.");
        const [sponsorPeriod] = await tx.select().from(dutaSimSubscriptions).where(eq(dutaSimSubscriptions.userId, sponsor.userId)).orderBy(desc(dutaSimSubscriptions.period)).limit(1);
        if (!sponsorPeriod || sponsorPeriod.endsAt <= now) throw new EnrollmentError(400, "Kode referral hanya berlaku dari Duta dengan langganan aktif.");
        sponsorId = sponsor.userId;
      }
      const [updated] = await tx.update(dutaMembers).set({
        sponsorId, joinedAt: member.joinedAt ?? now, activityConsentAt: member.activityConsentAt ?? now,
      }).where(eq(dutaMembers.userId, userId)).returning();
      const [subscription] = await tx.insert(dutaSimSubscriptions).values({
        userId, period: (latest?.period ?? 0) + 1, startsAt: now, endsAt: nextSubscriptionEnd(now),
      }).returning();
      return membership(updated, subscription, now);
    });
    res.json(SimulateDutaSubscriptionResponse.parse(result));
  } catch (error) {
    if (error instanceof EnrollmentError) { res.status(error.status).json({ error: error.message }); return; }
    throw error;
  }
});

router.put("/duta/activity", async (req, res): Promise<void> => {
  const parsed = UpdateDutaActivityBody.strict().safeParse(req.body);
  if (!parsed.success || !validActivityDate(parsed.data.lastLoggedDate, new Date())) {
    res.status(400).json({ error: "Tanggal aktivitas tidak valid." }); return;
  }
  const lastDate = parsed.data.lastLoggedDate;
  const updated = await db.update(dutaMembers).set({
    // Preserve a more recent activity date from another device.
    lastLoggedDate: lastDate === null ? sql`${dutaMembers.lastLoggedDate}` : sql`greatest(${dutaMembers.lastLoggedDate}, ${lastDate}::date)`,
  }).where(and(eq(dutaMembers.userId, getAuth(req).userId!), isNotNull(dutaMembers.activityConsentAt))).returning({ userId: dutaMembers.userId });
  if (!updated.length) {
    res.status(403).json({ error: "Berbagi aktivitas belum disetujui melalui pendaftaran Duta." }); return;
  }
  res.sendStatus(204);
});

const onDutaError: ErrorRequestHandler = (_error, req, res, next) => {
  if (!req.path.startsWith("/duta")) { next(_error); return; }
  req.log.error("Duta request failed");
  res.status(503).json({ error: "Layanan Duta belum tersedia. Coba lagi sebentar." });
};
router.use(onDutaError);

export default router;
