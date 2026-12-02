import { clerkClient } from "@clerk/express";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@workspace/db";
import type { AdminBusinessAnalytics, GetAdminBusinessAnalyticsParams } from "@workspace/api-zod";
import { addCalendarDays, jakartaEndOfDayExclusive, jakartaStartOfDay } from "./analytics-utils";
import { directCommission, networkCommission } from "./duta-rules";
import { cityCentroid } from "./city-centroids";

type Row = Record<string, unknown>;
const n = (value: unknown) => Number(value ?? 0);
const nullable = (value: unknown) => value == null ? null : Number(value);
async function selectRows(query: SQL): Promise<Row[]> {
  return (await db.execute(query)).rows as Row[];
}
let countCache: { expires: number; value: number | null } | undefined;
async function registeredUsers(): Promise<number | null> {
  if (countCache && countCache.expires > Date.now()) return countCache.value;
  try {
    const value = await clerkClient.users.getCount();
    countCache = { expires: Date.now() + 300_000, value };
    return value;
  } catch {
    // Count is deliberately unavailable, not the size of the analytics sample.
    countCache = { expires: Date.now() + 60_000, value: null };
    return null;
  }
}

const metrics = sql`
  count(DISTINCT subject_id) FILTER (WHERE drink_count > 0)::int AS users,
  count(*) FILTER (WHERE drink_count > 0)::int AS recording_days,
  sum(total_ml) FILTER (WHERE drink_count > 0)::numeric /
    nullif(count(*) FILTER (WHERE drink_count > 0), 0) AS avg_daily_ml,
  sum(drink_count)::numeric / nullif(count(*) FILTER (WHERE drink_count > 0), 0) AS avg_drinks,
  count(*) FILTER (WHERE drink_count > 0 AND total_ml >= target_ml)::numeric * 100 /
    nullif(count(*) FILTER (WHERE drink_count > 0), 0) AS goal_percent,
  sum(gap_minutes)::numeric / nullif(sum(gap_count), 0) / 60 AS avg_gap_hours
`;
function readMetrics(row: Row = {}) {
  return {
    users: n(row.users), recordingDays: n(row.recording_days),
    avgDailyMl: nullable(row.avg_daily_ml), avgDrinks: nullable(row.avg_drinks),
    goalPercent: nullable(row.goal_percent), avgGapHours: nullable(row.avg_gap_hours),
  };
}

export async function businessAnalytics(
  { from, to, period }: GetAdminBusinessAnalyticsParams,
  dependencies: { rows?: (query: SQL) => Promise<Row[]>; countUsers?: () => Promise<number | null> } = {},
): Promise<AdminBusinessAnalytics> {
  const rows = dependencies.rows ?? selectRows;
  const countUsers = dependencies.countUsers ?? registeredUsers;
  // Period is a validated enum. Only this whitelisted SQL fragment is interpolated.
  const unit = sql.raw(`'${period === "day" ? "day" : period === "week" ? "week" : "month"}'`);
  const cutoff = new Date(Date.now() - 180 * 86400000);
  const base = sql`WITH records AS (
    SELECT e.subject_id, e.event_date, e.behavior,
      (e.behavior->>'totalMl')::numeric AS total_ml,
      (e.behavior->>'targetMl')::numeric AS target_ml,
      (e.behavior->>'drinkCount')::int AS drink_count,
      coalesce(g.minutes, 0) AS gap_minutes, coalesce(g.count, 0) AS gap_count
    FROM analytics_events e
    JOIN analytics_subjects s ON s.subject_id = e.subject_id
    JOIN analytics_consents c ON c.user_id = s.user_id AND c.enabled = true
    LEFT JOIN LATERAL (
      SELECT sum((v->>'minutes')::numeric) AS minutes, sum((v->>'count')::int) AS count
      FROM jsonb_array_elements(e.behavior->'gaps') v
    ) g ON true
    WHERE e.event_type = 'daily_hydration_summary' AND e.behavior IS NOT NULL
      AND e.event_date >= ${from}::date AND e.event_date <= ${to}::date
      AND e.received_at >= ${cutoff}
  )`;
  const [totalUsers, overallRows, coverageRows, hydrationRows, drinkRows, hourRows, daypartRows, segmentRows, cityRows, activityRows, dutaRows, subscriptionRows, commissionRows, consentRows] = await Promise.all([
    countUsers(),
    rows(sql`${base} SELECT ${metrics} FROM records`),
    rows(sql`${base} SELECT count(DISTINCT subject_id)::int AS users, count(*)::int AS days,
      min(event_date)::text AS first_date, max(event_date)::text AS last_date,
      (SELECT count(*)::int FROM (
        SELECT subject_id FROM records GROUP BY subject_id
        HAVING count(*) FILTER (WHERE behavior->>'city' IS NOT NULL) = 0
      ) missing) AS missing_city
      FROM records`),
    rows(sql`${base} SELECT to_char(date_trunc(${unit}, event_date), 'YYYY-MM-DD') AS period,
      count(DISTINCT subject_id) FILTER (WHERE drink_count > 0)::int AS users,
      count(*) FILTER (WHERE drink_count > 0)::int AS recording_days,
      sum(total_ml)::numeric / nullif(count(*) FILTER (WHERE drink_count > 0), 0) AS avg_daily_ml,
      sum(total_ml)::numeric / nullif(count(DISTINCT subject_id) FILTER (WHERE drink_count > 0), 0) AS avg_period_ml,
      sum(total_ml) AS total_ml
      FROM records GROUP BY 1 ORDER BY 1`),
    rows(sql`${base}, mixes AS (
      SELECT to_char(date_trunc(${unit}, event_date), 'YYYY-MM-DD') AS period, d->>'type' AS type,
        sum((d->>'ml')::numeric) AS ml, sum((d->>'count')::int)::int AS count
      FROM records CROSS JOIN LATERAL jsonb_array_elements(behavior->'drinks') d GROUP BY 1, 2
    ) SELECT *, coalesce(ml * 100 / nullif(sum(ml) OVER (PARTITION BY period), 0), 0) AS share_percent FROM mixes ORDER BY period, type`),
    rows(sql`${base}, h AS (
      SELECT (v->>'hour')::int AS hour, sum((v->>'count')::int)::int AS count,
        sum((v->>'ml')::numeric) AS ml,
        count(DISTINCT subject_id) FILTER (WHERE (v->>'count')::int > 0)::int AS users
      FROM records CROSS JOIN LATERAL jsonb_array_elements(behavior->'hours') v GROUP BY 1
    ), g AS (
      SELECT (v->>'hour')::int AS hour, sum((v->>'count')::int)::int AS gap_count,
        sum((v->>'minutes')::numeric) / nullif(sum((v->>'count')::int), 0) / 60 AS avg_gap_hours
      FROM records CROSS JOIN LATERAL jsonb_array_elements(behavior->'gaps') v GROUP BY 1
    ) SELECT h.*, g.avg_gap_hours, coalesce(g.gap_count, 0) AS gap_count FROM h LEFT JOIN g USING (hour) ORDER BY hour`),
    rows(sql`${base}, dayparts(label, hours, lo, hi, position) AS (
      VALUES ('Pagi', '05.00–10.59', 5, 10, 1), ('Siang', '11.00–14.59', 11, 14, 2),
        ('Sore', '15.00–17.59', 15, 17, 3), ('Malam', '18.00–04.59', 18, 4, 4)
    ) SELECT p.label, p.hours, p.position,
      count(*) FILTER (WHERE r.drink_count > 0)::int AS recording_days,
      count(*) FILTER (WHERE r.drink_count > 0 AND coalesce(h.count, 0) = 0)::int AS empty_days,
      sum(h.count)::int AS count, sum(g.minutes) / nullif(sum(g.count), 0) / 60 AS avg_gap_hours
    FROM dayparts p LEFT JOIN records r ON true
    LEFT JOIN LATERAL (
      SELECT sum((v->>'count')::int) AS count FROM jsonb_array_elements(r.behavior->'hours') v
      WHERE (CASE WHEN p.lo <= p.hi THEN (v->>'hour')::int BETWEEN p.lo AND p.hi
        ELSE (v->>'hour')::int >= p.lo OR (v->>'hour')::int <= p.hi END)
    ) h ON true
    LEFT JOIN LATERAL (
      SELECT sum((v->>'minutes')::numeric) AS minutes, sum((v->>'count')::int) AS count
      FROM jsonb_array_elements(r.behavior->'gaps') v
      WHERE (CASE WHEN p.lo <= p.hi THEN (v->>'hour')::int BETWEEN p.lo AND p.hi
        ELSE (v->>'hour')::int >= p.lo OR (v->>'hour')::int <= p.hi END)
    ) g ON true GROUP BY p.label, p.hours, p.position ORDER BY p.position`),
    rows(sql`${base} SELECT dim.dimension, coalesce(r.behavior->>dim.dimension, 'unknown') AS label, ${metrics}
      FROM records r CROSS JOIN (VALUES ('gender'), ('ageRange'), ('city'), ('activity'), ('exercise')) dim(dimension)
      GROUP BY dim.dimension, 2 ORDER BY dim.dimension, 2`),
    rows(sql`${base}, latest_city AS (
      SELECT DISTINCT ON (subject_id) subject_id, behavior->>'city' AS city
      FROM records WHERE behavior->>'city' IS NOT NULL ORDER BY subject_id, event_date DESC
    ) SELECT city, ${metrics}, count(DISTINCT r.subject_id)::int AS active_users,
      count(DISTINCT r.subject_id) FILTER (WHERE m.joined_at IS NOT NULL AND m.joined_at < ${jakartaEndOfDayExclusive(to)})::int AS duta_users,
      count(DISTINCT r.subject_id) FILTER (WHERE EXISTS (
        SELECT 1 FROM duta_sim_subscriptions sub WHERE sub.user_id = s.user_id
          AND sub.starts_at < ${jakartaEndOfDayExclusive(to)} AND sub.ends_at >= ${jakartaEndOfDayExclusive(to)}
      ))::int AS simulated_premium_users
      FROM records r JOIN latest_city USING (subject_id)
      JOIN analytics_subjects s USING (subject_id) LEFT JOIN duta_members m ON m.user_id = s.user_id
      GROUP BY city ORDER BY active_users DESC, city`),
    rows(sql`WITH active AS (
      SELECT DISTINCT e.subject_id, e.event_date
      FROM analytics_events e JOIN analytics_subjects s USING (subject_id)
      JOIN analytics_consents c ON c.user_id = s.user_id AND c.enabled = true
      WHERE e.event_date >= ${addCalendarDays(from, -29)}::date AND e.event_date <= ${to}::date
        AND e.received_at >= ${cutoff}
    ) SELECT d::date::text AS date,
      count(DISTINCT a.subject_id) FILTER (WHERE a.event_date = d::date)::int AS dau,
      count(DISTINCT a.subject_id)::int AS mau
      FROM generate_series(${from}::date, ${to}::date, '1 day'::interval) d
      LEFT JOIN active a ON a.event_date BETWEEN d::date - 29 AND d::date GROUP BY d ORDER BY d`),
    rows(sql`SELECT count(*)::int AS total, count(*) FILTER (WHERE sponsor_id IS NOT NULL)::int AS referred
      FROM duta_members WHERE joined_at >= ${jakartaStartOfDay(from)} AND joined_at < ${jakartaEndOfDayExclusive(to)}`),
    rows(sql`SELECT count(DISTINCT user_id) FILTER (WHERE starts_at < ${jakartaEndOfDayExclusive(to)}
        AND ends_at >= ${jakartaEndOfDayExclusive(to)})::int AS active,
      count(*) FILTER (WHERE starts_at >= ${jakartaStartOfDay(from)} AND starts_at < ${jakartaEndOfDayExclusive(to)})::int AS periods
      FROM duta_sim_subscriptions WHERE starts_at < ${jakartaEndOfDayExclusive(to)}`),
    rows(sql`SELECT sub.period, count(*) FILTER (WHERE m.sponsor_id IS NOT NULL)::int AS direct,
      count(*) FILTER (WHERE sponsor.sponsor_id IS NOT NULL)::int AS network
      FROM duta_sim_subscriptions sub JOIN duta_members m ON m.user_id = sub.user_id
      LEFT JOIN duta_members sponsor ON sponsor.user_id = m.sponsor_id
      WHERE sub.starts_at >= ${jakartaStartOfDay(from)} AND sub.starts_at < ${jakartaEndOfDayExclusive(to)} GROUP BY sub.period`),
    rows(sql`SELECT count(*)::int AS users FROM analytics_consents WHERE enabled = true`),
  ]);
  const cov = coverageRows[0] ?? {};
  const duta = dutaRows[0] ?? {};
  const subscriptions = subscriptionRows[0] ?? {};
  const activity = activityRows.map((r) => ({ date: String(r.date), dau: n(r.dau), mau: n(r.mau) }));
  return {
    from, to, period, timezone: "Asia/Jakarta",
    totalUsers, userCountSource: totalUsers === null ? "unavailable" : "clerk",
    analyticsUsers: n(consentRows[0]?.users), dau: activity.at(-1)?.dau ?? 0, mau: activity.at(-1)?.mau ?? 0,
    premiumUsers: null, revenueIdr: null, commissionIdr: null, financialStatus: "unavailable",
    newDuta: n(duta.total), referredDuta: n(duta.referred),
    acquisitionPercent: n(duta.total) ? n(duta.referred) / n(duta.total) * 100 : null,
    simulatedPremiumUsers: n(subscriptions.active), simulatedRevenueIdr: n(subscriptions.periods) * 30000,
    simulatedCommissionIdr: commissionRows.reduce((sum, r) => sum + directCommission(n(r.period)) * n(r.direct) + networkCommission(n(r.period)) * n(r.network), 0),
    coverage: { summaryUsers: n(cov.users), summaryDays: n(cov.days), firstDate: cov.first_date == null ? null : String(cov.first_date), lastDate: cov.last_date == null ? null : String(cov.last_date), missingCityUsers: n(cov.missing_city) },
    overall: readMetrics(overallRows[0]),
    hydration: hydrationRows.map((r) => ({ period: String(r.period), users: n(r.users), recordingDays: n(r.recording_days), avgDailyMl: nullable(r.avg_daily_ml), avgPeriodMl: nullable(r.avg_period_ml), totalMl: n(r.total_ml) })),
    drinks: drinkRows.map((r) => ({ period: String(r.period), type: String(r.type) as AdminBusinessAnalytics["drinks"][number]["type"], ml: n(r.ml), count: n(r.count), sharePercent: n(r.share_percent) })),
    hours: hourRows.map((r) => ({ hour: n(r.hour), count: n(r.count), ml: n(r.ml), users: n(r.users), avgGapHours: nullable(r.avg_gap_hours), gapCount: n(r.gap_count) })),
    dayparts: daypartRows.map((r) => ({ label: String(r.label), hours: String(r.hours), recordingDays: n(r.recording_days), emptyDays: n(r.empty_days), emptyPercent: n(r.recording_days) ? n(r.empty_days) / n(r.recording_days) * 100 : null, count: n(r.count), avgGapHours: nullable(r.avg_gap_hours) })),
    segments: segmentRows.map((r) => ({ ...readMetrics(r), dimension: String(r.dimension) as AdminBusinessAnalytics["segments"][number]["dimension"], label: String(r.label) })),
    cities: cityRows.map((r) => ({ ...readMetrics(r), city: String(r.city), activeUsers: n(r.active_users), dutaUsers: n(r.duta_users), simulatedPremiumUsers: n(r.simulated_premium_users), premiumUsers: null, revenueIdr: null, commissionIdr: null, ...cityCentroid(String(r.city)) })),
    activity,
  };
}
