import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray, or } from "drizzle-orm";
import { db, pool, familyActionEvents, familyProfiles, familyConnections, familyDays, familyReminders, familyPushDevices, dutaMembers, dutaSimSubscriptions, dutaSimWithdrawals } from "@workspace/db";
import { getFamilyDashboard, performFamilyAction, searchFamilyUsername, syncFamilyProgress } from "../src/lib/family-service";
import { checkFamilyPushReceipts, setFamilyPushDevice } from "../src/lib/family-push";
import { transactFinance } from "../src/lib/duta-finance";
import { familyDateBounds, validFamilyDays } from "../src/lib/family-rules";
import { FamilyActionBody, SyncFamilyProgressBody, DutaFinanceActionBody } from "@workspace/api-zod";

test("Family consent, ownership, zero-day replacement, revocation, races and simulated finance", async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const ids = ["a", "b", "c", "d", "e"].map((v) => `__ohiya_test_${suffix}_${v}`);
  const [a, b, c, d, e] = ids;
  const names = ["a", "b", "c"].map((v) => `test_${suffix}_${v}`);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const old = familyDateBounds(now).start;
  const failStatus = (status: number) => (err: unknown) => !!err && (err as { status: number }).status === status;
  try {
    assert.equal(FamilyActionBody.strict().safeParse({ action: "set_profile", username: names[0], userId: b }).success, false);
    assert.equal(DutaFinanceActionBody.strict().safeParse({ action: "request", simulationAcknowledged: false }).success, false);
    assert.equal(SyncFamilyProgressBody.safeParse({ consentToken: randomUUID(), revision: 0, days: [{ date: today, totalMl: -1, targetMl: 2500 }] }).success, false);
    assert.equal(validFamilyDays([{ date: "2026-02-30" }], now), false);
    assert.equal(validFamilyDays([{ date: today }, { date: today }], now), false);
    assert.equal(validFamilyDays([{ date: today, totalMl: 500, lastDrinkAt: new Date(now.getTime() + 30 * 60_000) }], now), false);
    assert.equal(validFamilyDays([{ date: today, totalMl: 0, lastDrinkAt: now.toISOString() }], now), false);
    for (let i = 0; i < 3; i++) await performFamilyAction(ids[i], { action: "set_profile", username: names[i] });
    await assert.rejects(performFamilyAction(c, { action: "set_profile", username: names[0] }), failStatus(409));
    assert.equal((await searchFamilyUsername(a, names[1].toUpperCase())).username, names[1]);
    assert.equal((await searchFamilyUsername(a, names[0])).username, null);
    await assert.rejects(performFamilyAction(a, { action: "request", username: names[0] }), failStatus(400));
    await assert.rejects(performFamilyAction(a, { action: "request", username: names[1] }), failStatus(400));
    let state = await performFamilyAction(a, { action: "request", username: names[1], consentAcknowledged: true });
    const connectionId = state.connections[0].id;
    await assert.rejects(performFamilyAction(b, { action: "request", username: names[0], consentAcknowledged: true }), failStatus(409));
    assert.equal(state.connections[0].mySharingConsent, true, "request starts the requester's pair-specific consent");
    assert.equal(state.connections[0].peerSharingConsent, false, "pending peers have not yet consented");
    assert.equal(state.connections[0].sharingEnabled, false, "pending requests never expose progress");
    await assert.rejects(performFamilyAction(c, { action: "accept", connectionId }), failStatus(403));
    await assert.rejects(performFamilyAction(a, { action: "accept", connectionId }), failStatus(409));
    await assert.rejects(performFamilyAction(b, { action: "cancel", connectionId }), failStatus(403));
    await assert.rejects(performFamilyAction(b, { action: "accept", connectionId }), failStatus(400));
    await performFamilyAction(b, { action: "accept", connectionId, consentAcknowledged: true });
    let aa = await getFamilyDashboard(a);
    let bb = await getFamilyDashboard(b);
    assert.equal(aa.connections[0].sharingEnabled, true, "accepting with disclosure enables only this pair");
    assert.equal(aa.connections[0].sharingLastDrinkTime, true, "pair acceptance includes the latest drink time");
    await syncFamilyProgress(a, { consentToken: aa.consentToken!, revision: aa.revision, days: [{ date: today, totalMl: 1200, targetMl: 2600, lastDrinkAt: now }] });
    bb = await getFamilyDashboard(b);
    assert.deepEqual(bb.connections[0].days, [{ date: today, totalMl: 1200, targetMl: 2600, lastDrinkAt: now.toISOString() }]);
    assert.equal((await getFamilyDashboard(c)).connections.length, 0);
    assert.equal(Object.keys(bb.connections[0]).some((k) => /email|userId|drinkType|sugar/i.test(k)), false);
    await syncFamilyProgress(b, { consentToken: bb.consentToken!, revision: bb.revision, days: [{ date: today, totalMl: 2222, targetMl: 2600, lastDrinkAt: now }] });
    const aToC = await performFamilyAction(a, { action: "request", username: names[2], consentAcknowledged: true });
    const aToCId = aToC.connections.find((connection) => connection.username === names[2])!.id;
    await performFamilyAction(c, { action: "accept", connectionId: aToCId, consentAcknowledged: true });
    const cc = await getFamilyDashboard(c);
    assert.deepEqual(cc.connections.map((connection) => connection.username), [names[0]], "C sees only the direct connection with A");
    assert.equal(cc.connections[0].days[0]?.totalMl, 1200, "B's daily volume is never exposed to A's other connection");
    await performFamilyAction(a, { action: "disconnect", connectionId: aToCId });
    await assert.rejects(syncFamilyProgress(a, { consentToken: aa.consentToken!, revision: aa.revision, days: [] }), failStatus(403), "pair changes invalidate queued snapshots");
    aa = await getFamilyDashboard(a);
    const snapshot = { consentToken: aa.consentToken!, revision: aa.revision, days: [{ date: today, totalMl: 0, targetMl: 2600, lastDrinkAt: null }] };
    const races = await Promise.allSettled([syncFamilyProgress(a, snapshot), syncFamilyProgress(a, snapshot)]);
    assert.equal(races.filter((r) => r.status === "fulfilled").length, 1, "optimistic snapshot revision");
    assert.equal((await getFamilyDashboard(b)).connections[0].days[0].totalMl, 0, "deletion replaces totals, never additive");
    assert.ok((await getFamilyDashboard(b)).connections[0].syncedAt);
    await assert.rejects(performFamilyAction(a, { action: "remind", connectionId }), failStatus(409), "push without an enrolled recipient device must be blocked");
    const token = `ExpoPushToken[fixture${suffix}]`;
    await setFamilyPushDevice(b, true, token);
    const originalFetch = globalThis.fetch;
    const ticketId = randomUUID();
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/push/send")) {
        const payload = JSON.parse(String(init?.body));
        assert.equal(payload.sound, "default");
        assert.equal(payload.channelId, "family-nudges");
        assert.deepEqual(payload.data, { type: "family-nudge" });
        assert.equal(/totalMl|lastDrinkAt|targetMl|username|sugar|drinkType/.test(String(init?.body)), false, "push payload must not leak hydration data");
        return new Response(JSON.stringify({ data: { status: "ok", id: ticketId } }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.endsWith("/push/getReceipts")) return new Response(JSON.stringify({ data: { [ticketId]: { status: "error", details: { error: "DeviceNotRegistered" } } } }), { status: 200, headers: { "Content-Type": "application/json" } });
      return originalFetch(input, init);
    };
    try {
      await performFamilyAction(a, { action: "remind", connectionId });
      bb = await getFamilyDashboard(b);
      assert.equal(bb.reminders.length, 1);
      assert.equal(bb.reminders[0].username, names[0]);
      assert.equal(bb.reminders[0].pushStatus, "queued");
      await checkFamilyPushReceipts(new Date(Date.now() + 16 * 60_000));
      bb = await getFamilyDashboard(b);
      assert.equal(bb.reminders[0].pushStatus, "failed", "an invalid receipt marks push as failed");
      assert.equal((await db.select().from(familyPushDevices).where(eq(familyPushDevices.userId, b))).length, 0, "invalid Expo tokens are pruned");
    } finally {
      globalThis.fetch = originalFetch;
    }
    await setFamilyPushDevice(b, true, token);
    assert.equal((await performFamilyAction(b, { action: "read_reminders" })).reminders[0].read, true);
    await assert.rejects(performFamilyAction(a, { action: "remind", connectionId }), failStatus(429));
    const stale = await getFamilyDashboard(a);
    await performFamilyAction(a, { action: "set_connection_consent", connectionId, enabled: false });
    assert.equal((await getFamilyDashboard(b)).connections[0].days.length, 0);
    assert.equal((await db.select().from(familyDays).where(eq(familyDays.userId, a))).length, 0);
    await assert.rejects(syncFamilyProgress(a, { consentToken: stale.consentToken!, revision: stale.revision, days: [] }), failStatus(403));
    aa = await performFamilyAction(a, { action: "set_connection_consent", connectionId, enabled: true, consentAcknowledged: true });
    assert.notEqual(aa.consentToken, stale.consentToken);
    await assert.rejects(performFamilyAction(a, { action: "remind", connectionId }), failStatus(429), "consent toggle cannot bypass rate limit");
    bb = await getFamilyDashboard(b);
    await syncFamilyProgress(b, { consentToken: bb.consentToken!, revision: bb.revision, days: [{ date: old, totalMl: 150, targetMl: 2500, lastDrinkAt: null }] });
    await performFamilyAction(a, { action: "disconnect", connectionId });
    assert.equal((await getFamilyDashboard(b)).connections.length, 0);
    assert.equal((await getFamilyDashboard(b)).reminders.length, 0);
    assert.equal((await db.select().from(familyDays).where(inArray(familyDays.userId, [a, b]))).length, 0);
    await assert.rejects(syncFamilyProgress(a, { consentToken: aa.consentToken!, revision: aa.revision, days: [] }), failStatus(403));
    // Rejection/cancellation and stable throttle after removing the request.
    state = await performFamilyAction(c, { action: "request", username: names[1], consentAcknowledged: true });
    await performFamilyAction(b, { action: "reject", connectionId: state.connections[0].id });
    await assert.rejects(performFamilyAction(c, { action: "request", username: names[1], consentAcknowledged: true }), failStatus(429));
    state = await performFamilyAction(b, { action: "request", username: names[2], consentAcknowledged: true });
    await performFamilyAction(b, { action: "cancel", connectionId: state.connections[0].id });
    assert.equal((await getFamilyDashboard(c)).connections.length, 0);

    // A separate accepted pair exercises network and credential failures without any real delivery.
    state = await performFamilyAction(c, { action: "request", username: names[0], consentAcknowledged: true });
    const secondConnection = state.connections[0].id;
    await performFamilyAction(a, { action: "accept", connectionId: secondConnection, consentAcknowledged: true });
    await performFamilyAction(c, { action: "set_connection_consent", connectionId: secondConnection, enabled: false });
    await setFamilyPushDevice(a, true, `ExpoPushToken[fixture_a${suffix}]`);
    globalThis.fetch = async () => { throw new Error("synthetic offline"); };
    try {
      await assert.rejects(performFamilyAction(c, { action: "remind", connectionId: secondConnection }), failStatus(503));
      assert.equal((await getFamilyDashboard(a)).reminders[0].pushStatus, "failed");
    } finally { globalThis.fetch = originalFetch; }
    // Sending failure is not retried automatically and cannot bypass the per-pair limit.
    await assert.rejects(performFamilyAction(c, { action: "remind", connectionId: secondConnection }), failStatus(429));
    await db.insert(familyActionEvents).values(Array.from({ length: 10 }, (_, i) => ({
      userId: a, peerId: `synthetic_other_${i}`, kind: "remind" as const,
    })));
    await setFamilyPushDevice(c, true, `ExpoPushToken[fixture_c${suffix}]`);
    await assert.rejects(performFamilyAction(a, { action: "remind", connectionId: secondConnection }), failStatus(429), "ten sends per hour across recipients");
    const safeDashboard = JSON.stringify(await getFamilyDashboard(a));
    assert.equal(safeDashboard.includes("ExpoPushToken["), false, "tokens never appear in dashboard responses");
    await setFamilyPushDevice(a, false);
    assert.equal((await db.select().from(familyPushDevices).where(eq(familyPushDevices.userId, a))).length, 0, "disable/logout removes tokens");
    await setFamilyPushDevice(c, false);
    await performFamilyAction(a, { action: "disconnect", connectionId: secondConnection });

    // A legacy profile-wide grant is not silently widened to latest-time sharing
    // when either member re-consents for one existing pair.
    await performFamilyAction(d, { action: "set_profile", username: `legacy_${suffix}_d` });
    await performFamilyAction(e, { action: "set_profile", username: `legacy_${suffix}_e` });
    await db.update(familyProfiles).set({ sharingEnabled: true }).where(inArray(familyProfiles.userId, [d, e]));
    const [legacyLink] = await db.insert(familyConnections).values({
      lowUserId: d, highUserId: e, requesterId: d, status: "accepted",
    }).returning({ id: familyConnections.id });
    await db.insert(familyDays).values({ userId: d, date: today, totalMl: 1600, targetMl: 2500, lastDrinkAt: now });
    let legacyDashboard = await getFamilyDashboard(e);
    assert.equal(legacyDashboard.connections[0].days[0].lastDrinkAt, null, "old aggregate consent never reveals an unapproved time");
    await performFamilyAction(e, { action: "set_connection_consent", connectionId: legacyLink.id, enabled: true, consentAcknowledged: true });
    assert.equal((await getFamilyDashboard(e)).connections[0].sharingEnabled, false, "one person's new pair consent is not enough");
    await performFamilyAction(d, { action: "set_connection_consent", connectionId: legacyLink.id, enabled: true, consentAcknowledged: true });
    legacyDashboard = await getFamilyDashboard(d);
    await syncFamilyProgress(d, {
      consentToken: legacyDashboard.consentToken!, revision: legacyDashboard.revision,
      days: [{ date: today, totalMl: 1600, targetMl: 2500, lastDrinkAt: now }],
    });
    assert.equal((await getFamilyDashboard(e)).connections[0].days[0].lastDrinkAt, now.toISOString(), "both sides can explicitly approve the pair's new data scope");

    // Synthetic referral subscriptions: direct month1 10k, month2 5k, level2 2k.
    for (const [id, sponsor] of [[a, null], [b, a], [c, b], [d, c], [e, null]] as const)
      await db.insert(dutaMembers).values({ userId: id, referralCode: `TEST${suffix}${id.slice(-1)}`, sponsorId: sponsor, joinedAt: now });
    for (const [id, period] of [[b, 1], [b, 2], [c, 1], [c, 7], [d, 1]] as const)
      await db.insert(dutaSimSubscriptions).values({ userId: id, period, startsAt: now, endsAt: new Date(now.getTime() + 86400000) });
    let finance = await transactFinance(a);
    assert.equal(finance.totalIdr, 17000, "excludes expired network commission and third level");
    assert.equal(finance.commissions.length, 3);
    assert.equal(finance.availableIdr, 17000);
    assert.equal((await transactFinance(e)).totalIdr, 0, "unrelated user cannot see commissions");
    const requestId = randomUUID();
    const input = { action: "request", simulationAcknowledged: true, requestId, amountIdr: 10000, bank: "Bank Demo", accountLast4: "1234" } as const;
    const requests = await Promise.all([transactFinance(a, input), transactFinance(a, input)]);
    assert.equal(requests[0].withdrawals.length, 1);
    finance = requests[1];
    assert.equal(finance.reservedIdr, 10000);
    assert.equal(finance.availableIdr, 7000);
    await assert.rejects(transactFinance(a, { ...input, requestId: randomUUID() }), failStatus(400));
    await assert.rejects(transactFinance(a, { ...input, amountIdr: 1000 }), failStatus(409));
    const withdrawalId = finance.withdrawals[0].id;
    await assert.rejects(transactFinance(e, { action: "succeed", simulationAcknowledged: true, withdrawalId }), failStatus(404));
    finance = await transactFinance(a, { action: "fail", simulationAcknowledged: true, withdrawalId });
    assert.equal(finance.availableIdr, 17000, "failure releases reserved simulated funds");
    await assert.rejects(transactFinance(a, { action: "succeed", simulationAcknowledged: true, withdrawalId }), failStatus(409));
    finance = await transactFinance(a, { ...input, requestId: randomUUID(), amountIdr: 5000 });
    const pending = finance.withdrawals.find((w) => w.status === "processing")!;
    finance = await transactFinance(a, { action: "succeed", simulationAcknowledged: true, withdrawalId: pending.id });
    assert.equal(finance.availableIdr, 12000);
    assert.equal(finance.withdrawnIdr, 5000);
    assert.equal(finance.totalIdr, finance.availableIdr + finance.reservedIdr + finance.withdrawnIdr);
    assert.equal(JSON.stringify(finance).includes('"userId"'), false);
    assert.equal(finance.withdrawals[0].accountLast4.length, 4);
  } finally {
    await db.delete(familyConnections).where(or(inArray(familyConnections.lowUserId, ids), inArray(familyConnections.highUserId, ids)));
    await db.delete(familyReminders).where(inArray(familyReminders.senderId, ids));
    await db.delete(familyPushDevices).where(inArray(familyPushDevices.userId, ids));
    await db.delete(familyActionEvents).where(inArray(familyActionEvents.userId, ids));
    await db.delete(familyDays).where(inArray(familyDays.userId, ids));
    await db.delete(familyProfiles).where(inArray(familyProfiles.userId, ids));
    await db.delete(dutaSimWithdrawals).where(inArray(dutaSimWithdrawals.userId, ids));
    await db.delete(dutaSimSubscriptions).where(inArray(dutaSimSubscriptions.userId, ids));
    // Clear synthetic sponsor links before deleting all fixture members.
    await db.update(dutaMembers).set({ sponsorId: null }).where(inArray(dutaMembers.userId, ids));
    await db.delete(dutaMembers).where(inArray(dutaMembers.userId, ids));
    await pool.end();
  }
});
