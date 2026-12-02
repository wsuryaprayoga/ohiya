import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql, eq } from "drizzle-orm";
import { db, pool, analyticsConsents, analyticsSubjects, analyticsEvents } from "@workspace/db";
import { ANALYTICS_NOTICE_VERSION, GetAdminBusinessAnalyticsResponse, RecordAnalyticsEventsBody, GrantAnalyticsConsentBody } from "@workspace/api-zod";
import { businessAnalytics } from "../src/lib/business-analytics";
import { validBehaviorSummary } from "../src/lib/behavior-validation";
import { cityCentroid } from "../src/lib/city-centroids";
import { jakartaDateKey, addCalendarDays } from "../src/lib/analytics-utils";
import { analyticsDate, behaviorSummary, ageRange } from "../../ohiya/lib/analytics-summary";
import { DEFAULT_SETTINGS } from "../../ohiya/lib/hydration";
after(async () => { await pool.end(); });

const at = (time: string) => Date.parse(`2026-12-01T${time}:00+07:00`);
const settings = { ...DEFAULT_SETTINGS, gender: "perempuan" as const, age: 33, activity: "sedang" as const, exerciseFrequency: "rutin" as const };
const entries = [
  { id: "pre", drinkType: "water" as const, amountMl: 150, timestamp: at("06:00") },
  { id: "a", drinkType: "water" as const, amountMl: 300, timestamp: at("08:00") },
  { id: "b", drinkType: "coffee" as const, amountMl: 200, timestamp: at("10:00") },
  { id: "future", drinkType: "soda" as const, amountMl: 300, timestamp: at("23:00") },
];
const summary = () => behaviorSummary(entries, settings, 2500, at("07:00"), at("12:00"), "Bandung");

test("summary excludes pre-consent, future, and other-day entries; never sends raw records", () => {
  const data = summary();
  assert.equal(data.totalMl, 500);
  assert.equal(data.drinkCount, 2);
  assert.equal(data.hours[8].ml, 300);
  assert.deepEqual(data.gaps, [{ hour: 8, minutes: 120, count: 1 }]);
  assert.equal(data.gender, "female");
  assert.equal(data.ageRange, "25-34");
  assert.equal(data.exercise, "regular");
  assert.ok(validBehaviorSummary(data));
  for (const forbidden of ["timestamp", "sugar", "weightKg", "latitude", "longitude", "email", '"id"']) assert.ok(!JSON.stringify(data).includes(forbidden));
});
test("WIB midnight and age-band boundaries are stable", () => {
  assert.equal(analyticsDate(Date.parse("2026-12-01T17:00:00Z")), "2026-12-02");
  assert.equal(ageRange(24), "18-24"); assert.equal(ageRange(25), "25-34");
  assert.equal(ageRange(54), "45-54"); assert.equal(ageRange(55), "55-70");
  assert.equal(ageRange(17), "unknown"); assert.equal(ageRange(null), "unknown");
});
test("edits/deletes replace totals; no overnight gaps", () => {
  const result = behaviorSummary(entries.filter((e) => e.id !== "b"), settings, 2500, at("07:00"), at("12:00"), null);
  assert.equal(result.totalMl, 300); assert.equal(result.gaps.length, 0);
  assert.equal(result.city, null);
  const empty = behaviorSummary(entries, settings, 2500, at("07:00"), at("12:00") + 86400000, null);
  assert.equal(empty.totalMl, 0); assert.equal(empty.gaps.length, 0); assert.ok(validBehaviorSummary(empty));
});
test("invalid totals, duplicate buckets and old consent version are rejected", () => {
  const data = summary();
  assert.equal(validBehaviorSummary({ ...data, totalMl: 999 }), false);
  assert.equal(validBehaviorSummary({ ...data, hours: Array(24).fill(data.hours[8]) }), false);
  assert.equal(validBehaviorSummary({ ...data, gaps: [] }), false);
  assert.equal(GrantAnalyticsConsentBody.safeParse({ noticeVersion: "v1-2026-11-29", adultAttested: true }).success, false);
  assert.ok(GrantAnalyticsConsentBody.safeParse({ noticeVersion: ANALYTICS_NOTICE_VERSION, adultAttested: true }).success);
  assert.ok(RecordAnalyticsEventsBody.safeParse({ events: [{ eventType: "daily_hydration_summary", eventDate: "2026-12-01", platform: "android", appVersion: "1", loggedCountBucket: "two_to_four", goalReached: false, behavior: data }] }).success);
});
test("city mapping uses known settlement center, never guesses unknown city", () => {
  const bandung = cityCentroid("Kota Bandung");
  assert.ok(bandung.latitude != null && bandung.longitude != null);
  assert.deepEqual(cityCentroid("unknown-test-city"), { latitude: null, longitude: null });
});

test("Postgres aggregations, period grouping, coverage and withdrawal respect real sample totals", async () => {
  const rollback = new Error("EXPECTED_ROLLBACK");
  let verified = false;
  try {
    await db.transaction(async (tx) => {
      const today = jakartaDateKey();
      const yesterday = addCalendarDays(today, -1);
      const city = `Test-${randomUUID()}`;
      const owners = [`test-business-${randomUUID()}`, `test-business-${randomUUID()}`];
      const subjects = [randomUUID(), randomUUID()];
      await tx.insert(analyticsConsents).values(owners.map((userId) => ({ userId, enabled: true, enabledAt: new Date(), noticeVersion: ANALYTICS_NOTICE_VERSION })));
      await tx.insert(analyticsSubjects).values(subjects.map((subjectId, i) => ({ subjectId, userId: owners[i] })));
      const record = (ml: number) => {
        const s = summary();
        s.city = city; s.totalMl = ml; s.targetMl = 1000;
        s.drinks = s.drinks.map((d) => ({ ...d, ml: d.type === "water" ? ml / 2 : d.type === "coffee" ? ml / 2 : 0 }));
        s.hours = s.hours.map((h) => ({ ...h, ml: h.hour === 8 || h.hour === 10 ? ml / 2 : 0 }));
        return s;
      };
      for (const [subjectId, eventDate, ml] of [[subjects[0], yesterday, 300], [subjects[0], today, 600], [subjects[1], today, 900]] as const) {
        await tx.insert(analyticsEvents).values({ subjectId, eventDate, eventType: "daily_hydration_summary", platform: "android", appVersion: "test", loggedCountBucket: "two_to_four", goalReached: false, behavior: record(ml) });
      }
      const deps = { rows: async (q: Parameters<typeof tx.execute>[0]) => (await tx.execute(q)).rows as Record<string, unknown>[], countUsers: async () => 42 };
      for (const period of ["day", "week", "month"] as const) {
        const response = GetAdminBusinessAnalyticsResponse.parse(await businessAnalytics({ from: yesterday, to: today, period }, deps));
        const c = response.cities.find((item) => item.city === city)!;
        assert.ok(c, "test city returned");
        assert.equal(c.users, 2); assert.equal(c.activeUsers, 2); assert.equal(c.recordingDays, 3);
        assert.equal(c.avgDailyMl, 600); assert.equal(c.avgDrinks, 2);
        assert.equal(c.avgGapHours, 2); assert.equal(c.goalPercent, 0);
        assert.equal(c.revenueIdr, null); assert.equal(response.premiumUsers, null);
        assert.equal(response.totalUsers, 42);
        assert.equal(c.latitude, null);
        const segment = response.segments.find((item) => item.dimension === "city" && item.label === city)!;
        assert.equal(segment.avgDailyMl, 600);
        assert.ok(response.activity.length === 2);
        assert.ok(response.dayparts.every((p) => p.emptyDays <= p.recordingDays));
        assert.ok(response.hydration.every((p) => p.avgDailyMl == null || Number.isFinite(p.avgDailyMl)));
        const periods = [...new Set(response.drinks.map((d) => d.period))];
        for (const p of periods) {
          const mix = response.drinks.filter((d) => d.period === p);
          const volume = mix.reduce((v, d) => v + d.ml, 0);
          if (volume) assert.ok(Math.abs(mix.reduce((v, d) => v + d.sharePercent, 0) - 100) < 0.001);
        }
      }
      // Disabling consent must immediately remove a subject from admin behavior reads.
      await tx.update(analyticsConsents).set({ enabled: false }).where(eq(analyticsConsents.userId, owners[1]));
      const afterWithdrawal = await businessAnalytics({ from: yesterday, to: today, period: "day" }, deps);
      const remaining = afterWithdrawal.cities.find((item) => item.city === city)!;
      assert.equal(remaining.users, 1); assert.equal(remaining.recordingDays, 2); assert.equal(remaining.avgDailyMl, 450);
      // Upsert replaces, not appends; removing today's drinks changes the daily metrics.
      const zero = behaviorSummary([], settings, 1000, at("07:00"), at("12:00"), city);
      await tx.update(analyticsEvents).set({ behavior: zero, loggedCountBucket: "zero" }).where(sql`subject_id = ${subjects[0]} AND event_date = ${today}::date`);
      const afterDelete = await businessAnalytics({ from: yesterday, to: today, period: "day" }, deps);
      assert.equal(afterDelete.cities.find((item) => item.city === city)!.avgDailyMl, 300);
      verified = true;
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
  assert.ok(verified);
});
