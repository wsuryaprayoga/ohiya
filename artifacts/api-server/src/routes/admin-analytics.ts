import { Router, type ErrorRequestHandler, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import {
  analyticsAdminAudit,
  analyticsEvents,
  db,
} from "@workspace/db";
import {
  GetAdminAccessResponse,
  GetAdminAnalyticsActivityQueryParams,
  GetAdminAnalyticsActivityResponse,
  GetAdminAnalyticsCohortsQueryParams,
  GetAdminAnalyticsCohortsResponse,
  GetAdminAnalyticsOverviewQueryParams,
  GetAdminAnalyticsOverviewResponse,
  GetAdminAnalyticsPlatformsQueryParams,
  GetAdminAnalyticsPlatformsResponse,
  GetAdminDutaAnalyticsQueryParams,
  GetAdminDutaAnalyticsResponse,
  LogAdminAnalyticsExportBody,
  LogAdminAnalyticsExportResponse,
  GetAdminBusinessAnalyticsQueryParams,
  GetAdminBusinessAnalyticsResponse,
} from "@workspace/api-zod";
import { isConfiguredAdmin, configuredAdminEmails, requireOhiyaAdmin } from "../middlewares/requireOhiyaAdmin";
import {
  addCalendarDays,
  ANALYTICS_RETENTION_DAYS,
  jakartaDateKey,
  isValidAnalyticsRange,
  jakartaEndOfDayExclusive,
  jakartaStartOfDay,
  monthKeysBetween,
} from "../lib/analytics-utils";
import { directCommission, networkCommission } from "../lib/duta-rules";
import { businessAnalytics } from "../lib/business-analytics";

const router: IRouter = Router();
const DAY_MS = 24 * 60 * 60 * 1000;
const EVENT_CUTOFF = () => new Date(Date.now() - ANALYTICS_RETENTION_DAYS * DAY_MS);

function adminUserId(res: Parameters<typeof requireOhiyaAdmin>[1]): string {
  return String(res.locals.adminUserId);
}

function startOfJakartaDayFromRange(day: string): Date {
  return jakartaStartOfDay(day);
}

function endOfJakartaRangeExclusive(day: string): Date {
  return jakartaEndOfDayExclusive(day);
}

async function audit(
  userId: string,
  action: string,
  fromDate: string,
  toDate: string,
  dataset: string | null = null,
): Promise<void> {
  await db.insert(analyticsAdminAudit).values({
    adminUserId: userId,
    action,
    dataset,
    fromDate,
    toDate,
  });
}

function asNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseRows(result: { rows: unknown[] }): Array<Record<string, unknown>> {
  return result.rows as Array<Record<string, unknown>>;
}

async function getDutaAnalytics(from: string, to: string) {
  const start = startOfJakartaDayFromRange(from);
  const end = endOfJakartaRangeExclusive(to);
  const months = monthKeysBetween(from, to);
  const monthly = new Map(months.map((month) => [
    month,
    {
      month,
      recruits: 0,
      network: 0,
      simulatedPeriods: 0,
      directCommissionIdr: 0,
      networkCommissionIdr: 0,
    },
  ]));

  const memberRows = parseRows(await db.execute(sql`
    SELECT
      to_char(m.joined_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS month,
      count(*) FILTER (WHERE m.sponsor_id IS NOT NULL)::int AS recruits,
      count(*) FILTER (
        WHERE m.sponsor_id IS NOT NULL AND sponsor.sponsor_id IS NOT NULL
      )::int AS network
    FROM duta_members m
    LEFT JOIN duta_members sponsor ON sponsor.user_id = m.sponsor_id
    WHERE m.joined_at >= ${start} AND m.joined_at < ${end}
    GROUP BY month
  `));

  for (const row of memberRows) {
    const month = monthly.get(String(row.month));
    if (!month) continue;
    month.recruits = asNumber(row.recruits);
    month.network = asNumber(row.network);
  }

  const periodRows = parseRows(await db.execute(sql`
    SELECT
      to_char(period.starts_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS month,
      period.period AS period,
      count(*)::int AS simulated_periods,
      count(*) FILTER (WHERE member.sponsor_id IS NOT NULL)::int AS direct_periods,
      count(*) FILTER (
        WHERE sponsor.sponsor_id IS NOT NULL
      )::int AS network_periods
    FROM duta_sim_subscriptions period
    INNER JOIN duta_members member ON member.user_id = period.user_id
    LEFT JOIN duta_members sponsor ON sponsor.user_id = member.sponsor_id
    WHERE period.starts_at >= ${start} AND period.starts_at < ${end}
    GROUP BY month, period.period
  `));

  for (const row of periodRows) {
    const month = monthly.get(String(row.month));
    if (!month) continue;
    const period = asNumber(row.period);
    const simulatedPeriods = asNumber(row.simulated_periods);
    const directPeriods = asNumber(row.direct_periods);
    const networkPeriods = asNumber(row.network_periods);
    month.simulatedPeriods += simulatedPeriods;
    month.directCommissionIdr += directCommission(period) * directPeriods;
    month.networkCommissionIdr += networkCommission(period) * networkPeriods;
  }

  const [memberCountRow] = parseRows(await db.execute(sql`
    SELECT count(*)::int AS duta_members
    FROM duta_members
    WHERE joined_at IS NOT NULL
  `));
  const [activeSubscriptionRow] = parseRows(await db.execute(sql`
    SELECT count(*)::int AS active_subscriptions
    FROM duta_sim_subscriptions latest
    WHERE latest.ends_at > now()
      AND latest.period = (
        SELECT max(previous.period)
        FROM duta_sim_subscriptions previous
        WHERE previous.user_id = latest.user_id
      )
  `));

  const monthlyRows = [...monthly.values()];
  const recruits = monthlyRows.reduce((sum, row) => sum + row.recruits, 0);
  const network = monthlyRows.reduce((sum, row) => sum + row.network, 0);
  const simulatedCommissionIdr = monthlyRows.reduce(
    (sum, row) => sum + row.directCommissionIdr + row.networkCommissionIdr,
    0,
  );

  return GetAdminDutaAnalyticsResponse.parse({
    simulationOnly: true,
    dutaMembers: asNumber(memberCountRow?.duta_members),
    recruits,
    network,
    activeSubscriptions: asNumber(activeSubscriptionRow?.active_subscriptions),
    simulatedCommissionIdr,
    monthly: monthlyRows,
  });
}

router.get("/admin/access", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const userId = getAuth(req).userId;
  if (!userId) {
    res.status(401).json({ error: "Silakan masuk untuk memeriksa akses admin." });
    return;
  }

  const configured = configuredAdminEmails().size > 0;
  if (!configured) {
    res.json(GetAdminAccessResponse.parse({ authorized: false, configured: false }));
    return;
  }

  try {
    const authorized = await isConfiguredAdmin(userId);
    res.json(GetAdminAccessResponse.parse({ authorized, configured: true }));
  } catch (error) {
    req.log.error({ err: error }, "Ohiya admin access status unavailable");
    res.status(503).json({ error: "Pemeriksaan akses admin belum tersedia." });
  }
});

router.use("/admin/analytics", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
router.use("/admin/analytics", requireOhiyaAdmin);

router.get("/admin/analytics/business", async (req, res): Promise<void> => {
  const parsed = GetAdminBusinessAnalyticsQueryParams.safeParse(req.query);
  if (!parsed.success || !isValidAnalyticsRange(parsed.data.from, parsed.data.to)) {
    res.status(400).json({ error: "Pilih rentang tanggal yang valid, maksimal 180 hari hingga hari ini." });
    return;
  }
  const response = GetAdminBusinessAnalyticsResponse.parse(await businessAnalytics(parsed.data));
  await audit(adminUserId(res), "view_business", parsed.data.from, parsed.data.to);
  res.json(response);
});

router.get("/admin/analytics/overview", async (req, res): Promise<void> => {
  const parsed = GetAdminAnalyticsOverviewQueryParams.safeParse(req.query);
  if (!parsed.success || !isValidAnalyticsRange(parsed.data.from, parsed.data.to)) {
    res.status(400).json({ error: "Pilih rentang tanggal yang valid, maksimal 180 hari hingga hari ini." });
    return;
  }
  const { from, to } = parsed.data;
  const start = startOfJakartaDayFromRange(from);
  const end = endOfJakartaRangeExclusive(to);
  const cutoff = EVENT_CUTOFF();
  const today = jakartaDateKey();
  const activationLastEligible = addCalendarDays(today, -6);
  const day7LastEligible = addCalendarDays(today, -13);

  const rows = parseRows(await db.execute(sql`
    SELECT
      count(DISTINCT s.subject_id)::int AS consented_users,
      count(DISTINCT s.subject_id) FILTER (
        WHERE s.created_at >= ${start} AND s.created_at < ${end}
      )::int AS new_consents,
      count(DISTINCT s.subject_id) FILTER (
        WHERE s.created_at >= ${start} AND s.created_at < ${end}
          AND (s.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${activationLastEligible}::date
          AND EXISTS (
            SELECT 1 FROM analytics_events e
            WHERE e.subject_id = s.subject_id
              AND e.event_type = 'daily_hydration_summary'
              AND e.logged_count_bucket <> 'zero'
              AND e.received_at >= ${cutoff}
              AND e.event_date >= (s.created_at AT TIME ZONE 'Asia/Jakarta')::date
              AND e.event_date < ((s.created_at AT TIME ZONE 'Asia/Jakarta')::date + 7)
          )
      )::int AS activated_users,
      count(DISTINCT s.subject_id) FILTER (
        WHERE s.created_at >= ${start} AND s.created_at < ${end}
          AND (s.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${activationLastEligible}::date
      )::int AS activation_eligible_users,
      count(DISTINCT s.subject_id) FILTER (
        WHERE s.created_at >= ${start} AND s.created_at < ${end}
          AND (s.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${day7LastEligible}::date
      )::int AS retention_day7_eligible_users,
      count(DISTINCT s.subject_id) FILTER (
        WHERE s.created_at >= ${start} AND s.created_at < ${end}
          AND (s.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${day7LastEligible}::date
          AND EXISTS (
            SELECT 1 FROM analytics_events e
            WHERE e.subject_id = s.subject_id
              AND e.event_type = 'daily_hydration_summary'
              AND e.logged_count_bucket <> 'zero'
              AND e.received_at >= ${cutoff}
              AND e.event_date >= ((s.created_at AT TIME ZONE 'Asia/Jakarta')::date + 7)
              AND e.event_date < ((s.created_at AT TIME ZONE 'Asia/Jakarta')::date + 14)
          )
      )::int AS retained_day7_users
    FROM analytics_subjects s
    INNER JOIN analytics_consents c ON c.user_id = s.user_id
    WHERE c.enabled = true
  `));
  const cohort = rows[0] ?? {};

  const [activeRow] = await db
    .select({ count: sql<number>`count(DISTINCT ${analyticsEvents.subjectId})::int` })
    .from(analyticsEvents)
    .where(and(
      gte(analyticsEvents.eventDate, from),
      lte(analyticsEvents.eventDate, to),
      gte(analyticsEvents.receivedAt, cutoff),
    ));
  const duta = await getDutaAnalytics(from, to);
  const newConsents = asNumber(cohort.new_consents);
  const activatedUsers = asNumber(cohort.activated_users);
  const activationEligibleUsers = asNumber(cohort.activation_eligible_users);
  const eligibleUsers = asNumber(cohort.retention_day7_eligible_users);
  const retainedUsers = asNumber(cohort.retained_day7_users);
  const response = GetAdminAnalyticsOverviewResponse.parse({
    from,
    to,
    consentedUsers: asNumber(cohort.consented_users),
    newConsents,
    activeUsers: asNumber(activeRow?.count),
    activatedUsers,
    activationEligibleUsers,
    activationRatePercent: activationEligibleUsers ? activatedUsers / activationEligibleUsers * 100 : 0,
    retainedDay7Percent: eligibleUsers ? retainedUsers / eligibleUsers * 100 : 0,
    retentionDay7EligibleUsers: eligibleUsers,
    dutaMembers: duta.dutaMembers,
    recruits: duta.recruits,
    network: duta.network,
    simulatedActiveSubscriptions: duta.activeSubscriptions,
    simulatedCommissionIdr: duta.simulatedCommissionIdr,
    simulationOnly: true,
    retentionDays: ANALYTICS_RETENTION_DAYS,
  });
  await audit(adminUserId(res), "view_overview", from, to);
  res.json(response);
});

router.get("/admin/analytics/activity", async (req, res): Promise<void> => {
  const parsed = GetAdminAnalyticsActivityQueryParams.safeParse(req.query);
  if (!parsed.success || !isValidAnalyticsRange(parsed.data.from, parsed.data.to)) {
    res.status(400).json({ error: "Pilih rentang tanggal yang valid, maksimal 180 hari hingga hari ini." });
    return;
  }
  const { from, to } = parsed.data;
  const rows = await db
    .select({
      date: analyticsEvents.eventDate,
      activeUsers: sql<number>`count(DISTINCT ${analyticsEvents.subjectId})::int`,
      hydrationUsers: sql<number>`count(DISTINCT ${analyticsEvents.subjectId}) FILTER (WHERE ${analyticsEvents.eventType} = 'daily_hydration_summary' AND ${analyticsEvents.loggedCountBucket} <> 'zero')::int`,
      goalReachedPercent: sql<number>`
        coalesce(
          count(DISTINCT ${analyticsEvents.subjectId}) FILTER (
            WHERE ${analyticsEvents.eventType} = 'daily_hydration_summary'
              AND ${analyticsEvents.loggedCountBucket} <> 'zero'
              AND ${analyticsEvents.goalReached} = true
          )::numeric * 100 /
          nullif(count(DISTINCT ${analyticsEvents.subjectId}) FILTER (
            WHERE ${analyticsEvents.eventType} = 'daily_hydration_summary'
              AND ${analyticsEvents.loggedCountBucket} <> 'zero'
          ), 0),
          0
        )
      `,
    })
    .from(analyticsEvents)
    .where(and(
      gte(analyticsEvents.eventDate, from),
      lte(analyticsEvents.eventDate, to),
      gte(analyticsEvents.receivedAt, EVENT_CUTOFF()),
    ))
    .groupBy(analyticsEvents.eventDate)
    .orderBy(analyticsEvents.eventDate);

  const byDate = new Map(rows.map((row) => [row.date, row]));
  const series = [];
  for (let date = from; date <= to; date = addCalendarDays(date, 1)) {
    const row = byDate.get(date);
    series.push({
      date,
      activeUsers: asNumber(row?.activeUsers),
      hydrationUsers: asNumber(row?.hydrationUsers),
      goalReachedPercent: asNumber(row?.goalReachedPercent),
    });
  }

  const response = GetAdminAnalyticsActivityResponse.parse(series);
  await audit(adminUserId(res), "view_activity", from, to);
  res.json(response);
});

router.get("/admin/analytics/cohorts", async (req, res): Promise<void> => {
  const parsed = GetAdminAnalyticsCohortsQueryParams.safeParse(req.query);
  if (!parsed.success || !isValidAnalyticsRange(parsed.data.from, parsed.data.to)) {
    res.status(400).json({ error: "Pilih rentang tanggal yang valid, maksimal 180 hari hingga hari ini." });
    return;
  }
  const { from, to } = parsed.data;
  const start = startOfJakartaDayFromRange(from);
  const end = endOfJakartaRangeExclusive(to);
  const cutoff = EVENT_CUTOFF();
  const today = jakartaDateKey();
  const activationLastEligible = addCalendarDays(today, -6);
  const day7LastEligible = addCalendarDays(today, -13);
  const day30LastEligible = addCalendarDays(today, -36);

  const rows = parseRows(await db.execute(sql`
    SELECT
      to_char(s.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') AS "cohortMonth",
      count(DISTINCT s.subject_id)::int AS "consentedUsers",
      count(DISTINCT s.subject_id) FILTER (
        WHERE (s.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${activationLastEligible}::date
          AND EXISTS (
          SELECT 1 FROM analytics_events e
          WHERE e.subject_id = s.subject_id
            AND e.event_type = 'daily_hydration_summary'
            AND e.logged_count_bucket <> 'zero'
            AND e.received_at >= ${cutoff}
            AND e.event_date >= (s.created_at AT TIME ZONE 'Asia/Jakarta')::date
            AND e.event_date < ((s.created_at AT TIME ZONE 'Asia/Jakarta')::date + 7)
        )
      )::int AS "activatedWithin7Days",
      count(DISTINCT s.subject_id) FILTER (
        WHERE (s.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${activationLastEligible}::date
      )::int AS "activationEligibleUsers",
      count(DISTINCT s.subject_id) FILTER (
        WHERE (s.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${day7LastEligible}::date
      )::int AS "day7EligibleUsers",
      count(DISTINCT s.subject_id) FILTER (
        WHERE (s.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${day7LastEligible}::date
          AND EXISTS (
            SELECT 1 FROM analytics_events e
            WHERE e.subject_id = s.subject_id
              AND e.event_type = 'daily_hydration_summary'
              AND e.logged_count_bucket <> 'zero'
              AND e.received_at >= ${cutoff}
              AND e.event_date >= ((s.created_at AT TIME ZONE 'Asia/Jakarta')::date + 7)
              AND e.event_date < ((s.created_at AT TIME ZONE 'Asia/Jakarta')::date + 14)
          )
      )::int AS "retainedDay7Users",
      count(DISTINCT s.subject_id) FILTER (
        WHERE (s.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${day30LastEligible}::date
      )::int AS "day30EligibleUsers",
      count(DISTINCT s.subject_id) FILTER (
        WHERE (s.created_at AT TIME ZONE 'Asia/Jakarta')::date <= ${day30LastEligible}::date
          AND EXISTS (
            SELECT 1 FROM analytics_events e
            WHERE e.subject_id = s.subject_id
              AND e.event_type = 'daily_hydration_summary'
              AND e.logged_count_bucket <> 'zero'
              AND e.received_at >= ${cutoff}
              AND e.event_date >= ((s.created_at AT TIME ZONE 'Asia/Jakarta')::date + 30)
              AND e.event_date < ((s.created_at AT TIME ZONE 'Asia/Jakarta')::date + 37)
          )
      )::int AS "retainedDay30Users"
    FROM analytics_subjects s
    INNER JOIN analytics_consents c ON c.user_id = s.user_id
    WHERE c.enabled = true
      AND s.created_at >= ${start}
      AND s.created_at < ${end}
    GROUP BY 1
    ORDER BY 1
  `));

  const response = GetAdminAnalyticsCohortsResponse.parse(rows);
  await audit(adminUserId(res), "view_cohorts", from, to);
  res.json(response);
});

router.get("/admin/analytics/platforms", async (req, res): Promise<void> => {
  const parsed = GetAdminAnalyticsPlatformsQueryParams.safeParse(req.query);
  if (!parsed.success || !isValidAnalyticsRange(parsed.data.from, parsed.data.to)) {
    res.status(400).json({ error: "Pilih rentang tanggal yang valid, maksimal 180 hari hingga hari ini." });
    return;
  }
  const { from, to } = parsed.data;
  const rows = await db
    .select({
      platform: analyticsEvents.platform,
      appVersion: analyticsEvents.appVersion,
      activeUsers: sql<number>`count(DISTINCT ${analyticsEvents.subjectId})::int`,
      hydrationDays: sql<number>`count(*) FILTER (WHERE ${analyticsEvents.eventType} = 'daily_hydration_summary' AND ${analyticsEvents.loggedCountBucket} <> 'zero')::int`,
    })
    .from(analyticsEvents)
    .where(and(
      gte(analyticsEvents.eventDate, from),
      lte(analyticsEvents.eventDate, to),
      gte(analyticsEvents.receivedAt, EVENT_CUTOFF()),
    ))
    .groupBy(analyticsEvents.platform, analyticsEvents.appVersion)
    .orderBy(analyticsEvents.platform, analyticsEvents.appVersion);

  const response = GetAdminAnalyticsPlatformsResponse.parse(rows);
  await audit(adminUserId(res), "view_platforms", from, to);
  res.json(response);
});

router.get("/admin/analytics/duta", async (req, res): Promise<void> => {
  const parsed = GetAdminDutaAnalyticsQueryParams.safeParse(req.query);
  if (!parsed.success || !isValidAnalyticsRange(parsed.data.from, parsed.data.to)) {
    res.status(400).json({ error: "Pilih rentang tanggal yang valid, maksimal 180 hari hingga hari ini." });
    return;
  }
  const { from, to } = parsed.data;
  const response = await getDutaAnalytics(from, to);
  await audit(adminUserId(res), "view_duta", from, to);
  res.json(response);
});

router.post("/admin/analytics/exports", async (req, res): Promise<void> => {
  const parsed = LogAdminAnalyticsExportBody.strict().safeParse(req.body);
  if (!parsed.success || !isValidAnalyticsRange(parsed.data.from, parsed.data.to)) {
    res.status(400).json({ error: "Rentang atau jenis ekspor tidak valid." });
    return;
  }
  await audit(adminUserId(res), "export_csv", parsed.data.from, parsed.data.to, parsed.data.dataset);
  res.json(LogAdminAnalyticsExportResponse.parse({ accepted: true }));
});

const onAdminAnalyticsError: ErrorRequestHandler = (error, req, res, next) => {
  if (!req.path.startsWith("/admin")) {
    next(error);
    return;
  }
  req.log.error({ err: error }, "Admin analytics request failed");
  if (!res.headersSent) {
    res.status(503).json({ error: "Dashboard analitik belum tersedia. Coba lagi nanti." });
  }
};

router.use(onAdminAnalyticsError);

export default router;
