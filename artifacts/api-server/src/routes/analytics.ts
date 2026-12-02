import { Router, type ErrorRequestHandler, type IRouter, type Request } from "express";
import { getAuth } from "@clerk/express";
import { eq } from "drizzle-orm";
import {
  analyticsConsentHistory,
  analyticsConsents,
  analyticsEvents,
  analyticsSubjects,
  db,
} from "@workspace/db";
import {
  ANALYTICS_NOTICE_VERSION,
  GetAnalyticsConsentResponse,
  GrantAnalyticsConsentBody,
  GrantAnalyticsConsentResponse,
  RecordAnalyticsEventsBody,
  RecordAnalyticsEventsResponse,
} from "@workspace/api-zod";
import {
  isAllowedEventDate,
  isCalendarDate,
} from "../lib/analytics-utils";
import { validBehaviorSummary } from "../lib/behavior-validation";

const router: IRouter = Router();

function signedInUserId(req: Request): string | null {
  return getAuth(req).userId ?? null;
}

function consentResponse(consent?: typeof analyticsConsents.$inferSelect) {
  return GetAnalyticsConsentResponse.parse({
    enabled: Boolean(consent?.enabled),
    enabledAt: consent?.enabledAt ?? null,
    noticeVersion: consent?.noticeVersion ?? null,
    retentionDays: 180,
  });
}

router.use("/analytics", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.get("/analytics/consent", async (req, res): Promise<void> => {
  const userId = signedInUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Silakan masuk untuk mengelola izin analitik." });
    return;
  }
  const [consent] = await db
    .select()
    .from(analyticsConsents)
    .where(eq(analyticsConsents.userId, userId))
    .limit(1);
  res.json(consentResponse(consent));
});

router.post("/analytics/consent", async (req, res): Promise<void> => {
  const userId = signedInUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Silakan masuk untuk mengelola izin analitik." });
    return;
  }

  const parsed = GrantAnalyticsConsentBody.strict().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Persetujuan hanya tersedia setelah konfirmasi usia 18 tahun ke atas." });
    return;
  }
  if (parsed.data.noticeVersion !== ANALYTICS_NOTICE_VERSION) {
    res.status(400).json({ error: "Kebijakan privasi telah diperbarui. Muat ulang aplikasi sebelum memberi persetujuan." });
    return;
  }

  const now = new Date();
  const consent = await db.transaction(async (tx) => {
    await tx
      .insert(analyticsConsents)
      .values({ userId, enabled: false })
      .onConflictDoNothing({ target: analyticsConsents.userId });

    const [current] = await tx
      .select()
      .from(analyticsConsents)
      .where(eq(analyticsConsents.userId, userId))
      .for("update");

    if (!current) throw new Error("Analytics consent row unavailable");
    if (!current.enabled || current.noticeVersion !== parsed.data.noticeVersion) {
      const [updated] = await tx
        .update(analyticsConsents)
        .set({
          enabled: true,
          enabledAt: now,
          revokedAt: null,
          noticeVersion: parsed.data.noticeVersion,
        })
        .where(eq(analyticsConsents.userId, userId))
        .returning();

      if (!current.enabled) {
        await tx
          .insert(analyticsSubjects)
          .values({ userId })
          .onConflictDoNothing({ target: analyticsSubjects.userId });
      }

      await tx.insert(analyticsConsentHistory).values({
        userId,
        action: current.enabled ? "notice_updated" : "granted",
        noticeVersion: parsed.data.noticeVersion,
      });
      return updated;
    }
    return current;
  });

  res.json(GrantAnalyticsConsentResponse.parse({
    enabled: consent.enabled,
    enabledAt: consent.enabledAt,
    noticeVersion: consent.noticeVersion,
    retentionDays: 180,
  }));
});

router.delete("/analytics/consent", async (req, res): Promise<void> => {
  const userId = signedInUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Silakan masuk untuk mengelola izin analitik." });
    return;
  }

  await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(analyticsConsents)
      .where(eq(analyticsConsents.userId, userId))
      .for("update");
    if (!current?.enabled) return;

    const [subject] = await tx
      .select({ subjectId: analyticsSubjects.subjectId })
      .from(analyticsSubjects)
      .where(eq(analyticsSubjects.userId, userId))
      .limit(1);
    if (subject) {
      await tx.delete(analyticsEvents).where(eq(analyticsEvents.subjectId, subject.subjectId));
    }
    await tx.delete(analyticsSubjects).where(eq(analyticsSubjects.userId, userId));
    await tx
      .update(analyticsConsents)
      .set({ enabled: false, revokedAt: new Date() })
      .where(eq(analyticsConsents.userId, userId));
    await tx.insert(analyticsConsentHistory).values({
      userId,
      action: "revoked",
      noticeVersion: current.noticeVersion,
    });
  });
  res.sendStatus(204);
});

class AnalyticsRequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

router.post("/analytics/events", async (req, res): Promise<void> => {
  const userId = signedInUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Silakan masuk untuk mengirim ringkasan analitik." });
    return;
  }

  const parsed = RecordAnalyticsEventsBody.strict().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Format ringkasan analitik tidak valid." });
    return;
  }

  for (const event of parsed.data.events) {
    if (!isCalendarDate(event.eventDate)) {
      res.status(400).json({ error: "Tanggal analitik tidak valid." });
      return;
    }
    const hasSummary = event.loggedCountBucket !== undefined || event.goalReached !== undefined || event.behavior !== undefined;
    if (
      (event.eventType === "daily_hydration_summary" &&
        (event.loggedCountBucket === undefined || event.goalReached === undefined)) ||
      (event.eventType !== "daily_hydration_summary" && hasSummary)
    ) {
      res.status(400).json({ error: "Ringkasan hidrasi hanya boleh dikirim pada event ringkasan harian." });
      return;
    }
    if (event.behavior) {
      const summary = event.behavior;
      const bucket = summary.drinkCount === 0 ? "zero" : summary.drinkCount === 1 ? "one" : summary.drinkCount <= 4 ? "two_to_four" : "five_or_more";
      if (!validBehaviorSummary(summary) || event.loggedCountBucket !== bucket ||
          event.goalReached !== (summary.drinkCount > 0 && summary.totalMl >= summary.targetMl)) {
        res.status(400).json({ error: "Total ringkasan, distribusi, jeda, dan pencapaian target tidak konsisten." });
        return;
      }
    }
  }

  try {
    const stored = await db.transaction(async (tx) => {
      const [consent] = await tx
        .select()
        .from(analyticsConsents)
        .where(eq(analyticsConsents.userId, userId))
        .for("update");
      if (
        !consent?.enabled ||
        consent.noticeVersion !== ANALYTICS_NOTICE_VERSION ||
        !consent.enabledAt
      ) {
        throw new AnalyticsRequestError(403, "Persetujuan analitik belum aktif.");
      }
      const [subject] = await tx
        .select({ subjectId: analyticsSubjects.subjectId })
        .from(analyticsSubjects)
        .where(eq(analyticsSubjects.userId, userId))
        .limit(1);
      if (!subject) throw new AnalyticsRequestError(403, "Persetujuan analitik belum aktif.");

      for (const event of parsed.data.events) {
        if (!isAllowedEventDate(event.eventDate, consent.enabledAt)) {
          throw new AnalyticsRequestError(400, "Tanggal analitik harus berada setelah persetujuan dan dekat dengan hari ini.");
        }
        await tx
          .insert(analyticsEvents)
          .values({
            subjectId: subject.subjectId,
            eventDate: event.eventDate,
            eventType: event.eventType,
            platform: event.platform,
            appVersion: event.appVersion,
            loggedCountBucket: event.loggedCountBucket ?? null,
            goalReached: event.goalReached ?? null,
            behavior: event.behavior ?? null,
          })
          .onConflictDoUpdate({
            target: [analyticsEvents.subjectId, analyticsEvents.eventDate, analyticsEvents.eventType],
            set: {
              platform: event.platform,
              appVersion: event.appVersion,
              loggedCountBucket: event.loggedCountBucket ?? null,
              goalReached: event.goalReached ?? null,
              behavior: event.behavior ?? null,
              receivedAt: new Date(),
            },
          });
      }
      return parsed.data.events.length;
    });

    req.log.info({ eventCount: stored }, "Consent-gated analytics batch accepted");
    res.json(RecordAnalyticsEventsResponse.parse({ accepted: true, stored }));
  } catch (error) {
    if (error instanceof AnalyticsRequestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    throw error;
  }
});

const onAnalyticsError: ErrorRequestHandler = (error, req, res, next) => {
  if (!req.path.startsWith("/analytics")) {
    next(error);
    return;
  }
  req.log.error({ err: error }, "Analytics request failed");
  if (!res.headersSent) {
    res.status(503).json({ error: "Layanan analitik belum tersedia. Coba lagi nanti." });
  }
};

router.use(onAnalyticsError);

export default router;
