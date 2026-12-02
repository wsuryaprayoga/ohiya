// Pure logic regressions, without React Native or a signed-in browser.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const output = fs.mkdtempSync(path.join(os.tmpdir(), 'ohiya-logic-'));
for (const name of ['hydration', 'body-profile', 'periods', 'weather', 'history-chart', 'insights', 'activity', 'family', 'finance', 'reminder-inbox', 'display-summaries', 'goal-celebration', 'achievements']) {
  const input = fs.readFileSync(path.join(__dirname, '..', 'lib', `${name}.ts`), 'utf8');
  const compiled = ts.transpileModule(input, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  fs.writeFileSync(path.join(output, `${name}.js`), compiled.outputText);
}
after(() => fs.rmSync(output, { recursive: true, force: true }));
const hydration = require(path.join(output, 'hydration.js'));
const body = require(path.join(output, 'body-profile.js'));
const periods = require(path.join(output, 'periods.js'));
const weather = require(path.join(output, 'weather.js'));
const historyChart = require(path.join(output, 'history-chart.js'));
const activity = require(path.join(output, 'activity.js'));
const family = require(path.join(output, 'family.js'));
const finance = require(path.join(output, 'finance.js'));
const inbox = require(path.join(output, 'reminder-inbox.js'));
const display = require(path.join(output, 'display-summaries.js'));
const celebration = require(path.join(output, 'goal-celebration.js'));
const badges = require(path.join(output, 'achievements.js'));
test('achievement names and all ten exact thresholds match the supplied badge table', () => {
  const stats = { totalMl: 999, targetDays: 0, bestStreak: 6, recruits: 0, bestDailySteps: 1999 };
  const initial = badges.achievements(stats);
  assert.equal(initial.length, 10);
  assert.ok(initial.every((b) => !b.earned));
  assert.deepEqual(initial.map((b) => b.name), ['First Drop', 'Hydro Hero', '7-Day Flow', 'Consistency Master', 'Buddy Drop', 'Hydro Connector', 'Hydro Legend', 'First Steps', 'Active Walker', 'Step Champion']);
  for (const [field, thresholds, indices] of [
    ['totalMl', [1000], [0]], ['targetDays', [1], [1]],
    ['bestStreak', [7, 28], [2, 3]], ['recruits', [1, 10, 30], [4, 5, 6]],
    ['bestDailySteps', [2000, 5000, 10000], [7, 8, 9]],
  ]) {
    thresholds.forEach((threshold, i) => {
      assert.equal(badges.achievements({ ...stats, [field]: threshold - 1 })[indices[i]].earned, false);
      assert.equal(badges.achievements({ ...stats, [field]: threshold })[indices[i]].earned, true);
    });
  }
  assert.ok(badges.achievements({ ...stats, recruits: null }).slice(4, 7).every((b) => !b.earned && b.value === null));
});
test('daily step record survives midnight and older storage without fabricated history', () => {
  assert.equal(badges.restoredBestSteps({ date: '2026-01-01', steps: 5000 }), 5000);
  assert.equal(badges.restoredBestSteps({ steps: 100, bestDailySteps: 10000 }), 10000);
  assert.equal(badges.restoredBestSteps({ steps: -100, bestDailySteps: Infinity }), 0);
  assert.equal(badges.restoredBestSteps(null), 0);
  assert.equal(badges.achievements({ totalMl: 0, targetDays: 0, bestStreak: 0, recruits: 0, bestDailySteps: 10000 })[9].earned, true);
});
test('hydration badges respect each day target including accepted step bonuses', () => {
  const entries = [1, 2, 3].map((day) => ({ id: `${day}`, drinkType: 'water', amountMl: 2500, timestamp: new Date(2026, 10, day, 12).getTime() }));
  const target = (t) => new Date(t).getDate() === 2 ? 2700 : 2500;
  assert.equal(hydration.daysTargetMet(entries, target), 2);
  assert.equal(hydration.bestStreak(entries, target), 1);
  assert.equal(hydration.bestStreak(entries, 2500), 3);
});
test('goal celebration triggers only when intake crosses the unchanged daily target', () => {
  const previous = { owner: 'user-a', day: '2026-12-01', consumed: 2200, target: 2250 };
  assert.equal(celebration.crossedGoalTarget(previous, { ...previous, consumed: 2250 }), true);
  assert.equal(celebration.crossedGoalTarget(previous, { ...previous, consumed: 2400 }), true);
  assert.equal(celebration.crossedGoalTarget({ ...previous, consumed: 2250 }, { ...previous, consumed: 2500 }), false);
  assert.equal(celebration.crossedGoalTarget(previous, { ...previous, target: 2000 }), false);
  assert.equal(celebration.crossedGoalTarget(previous, { ...previous, day: '2026-12-02' }), false);
  assert.equal(celebration.crossedGoalTarget(previous, { ...previous, owner: 'user-b' }), false);
  assert.equal(celebration.crossedGoalTarget(null, { ...previous, consumed: 2500 }), false);
});
test('home hydration message and urine-inspired color state follow daily target progress', () => {
  assert.equal(hydration.hydrationStatus(0, 2000), 'low');
  assert.equal(hydration.hydrationStatus(999, 2000), 'low');
  assert.equal(hydration.hydrationStatus(1000, 2000), 'mid');
  assert.equal(hydration.hydrationStatus(1999, 2000), 'mid');
  assert.equal(hydration.hydrationStatus(2000, 2000), 'good');
  assert.equal(hydration.hydrationStatus(2600, 2000), 'good');
  assert.equal(hydration.hydrationStatusMessage('low'), 'Anda kekurangan cairan. Segera minum!');
  assert.equal(hydration.hydrationStatusMessage('mid'), 'Anda kurang terhidrasi. Tingkatkan!');
  assert.equal(hydration.hydrationStatusMessage('good'), 'Anda terhidrasi dengan baik. Pertahankan!');
});
test('Duta totals use only the selected 3, 6 or 12 chart months, including empty data', () => {
  const chart = Array.from({ length: 12 }, (_, i) => ({ recruits: i + 1, network: i * 2 }));
  assert.deepEqual(display.growthTotals(chart.slice(-3)), { recruits: 33, network: 60 });
  assert.deepEqual(display.growthTotals(chart.slice(-6)), { recruits: 57, network: 102 });
  assert.deepEqual(display.growthTotals(chart), { recruits: 78, network: 132 });
  assert.deepEqual(display.growthTotals([]), { recruits: 0, network: 0 });
});
test('family today never uses yesterday and avoids division by zero', () => {
  const yesterday = { date: '2026-11-30', totalMl: 3000, targetMl: 2000, lastDrinkAt: '2026-11-30T12:00:00Z' };
  assert.deepEqual(display.familyToday([yesterday], '2026-12-01'), { totalMl: 0, targetMl: 0, lastDrinkAt: null, percent: 0 });
  assert.equal(display.familyToday([{ ...yesterday, date: '2026-12-01', targetMl: 0 }], '2026-12-01').percent, 0);
  assert.equal(display.familyToday([{ ...yesterday, date: '2026-12-01' }], '2026-12-01').percent, 150);
});
test('family nudges and scheduled reminders share chronology and unread state', () => {
  const messages = [
    { id: 'family-1', timestamp: 200, read: false }, { id: 'schedule-1', timestamp: 300, read: true },
    { id: 'schedule-2', timestamp: 500, read: false }, { id: 'family-2', timestamp: 100, read: false },
  ];
  const result = inbox.chronologicalInbox(messages, 400);
  assert.deepEqual(result.map((m) => m.id), ['schedule-1', 'family-1', 'family-2']);
  assert.equal(result.filter((m) => !m.read).length, 2);
  assert.equal(messages.length, 4);
});
const schedule = { enabled: true, intervalHours: 2, startHour: 7, endHour: 21 };
const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
test('scheduled inbox starts without historical or future messages', () => {
  const state = inbox.advanceInbox(null, schedule, at(1, 10));
  assert.deepEqual(state.messages, []);
  assert.equal(state.cursor, at(1, 10));
});
test('only elapsed reminder slots are generated once, newest first', () => {
  const initial = inbox.advanceInbox(null, schedule, at(1, 6));
  const updated = inbox.advanceInbox(initial, schedule, at(1, 11));
  assert.deepEqual(updated.messages.map((m) => m.timestamp), [at(1, 11), at(1, 9), at(1, 7)]);
  assert.equal(inbox.advanceInbox(updated, schedule, at(1, 11, 30)).messages.length, 3);
});
test('read state survives persistence and new reminders remain unread', () => {
  const initial = inbox.advanceInbox(null, schedule, at(1, 6));
  const state = inbox.advanceInbox(initial, schedule, at(1, 7));
  state.messages[0].read = true;
  const saved = inbox.parseInbox(JSON.stringify(state));
  const next = inbox.advanceInbox(saved, schedule, at(1, 9));
  assert.equal(next.messages[0].read, false);
  assert.equal(next.messages[1].read, true);
  assert.equal(state.messages.length, 1);
});
test('disabled or changed schedule never backfills imaginary messages', () => {
  const initial = inbox.advanceInbox(null, schedule, at(1, 6));
  const changed = inbox.advanceInbox(initial, { ...schedule, intervalHours: 1 }, at(1, 15));
  assert.equal(changed.messages.length, 0);
  assert.equal(inbox.advanceInbox(initial, { ...schedule, enabled: false }, at(1, 15)).messages.length, 0);
  assert.equal(inbox.advanceInbox(null, { ...schedule, intervalHours: 0 }, at(1, 15)).messages.length, 0);
});
test('reminders roll over midnight with no midnight or out-of-hours slot', () => {
  const initial = inbox.advanceInbox(null, schedule, at(1, 20));
  const next = inbox.advanceInbox(initial, schedule, at(2, 7));
  assert.deepEqual(next.messages.map((m) => m.timestamp), [at(2, 7), at(1, 21)]);
});
test('offline catch-up is bounded, unique, and never dated in the future', () => {
  const initial = inbox.advanceInbox(null, schedule, at(1, 6));
  const next = inbox.advanceInbox(initial, schedule, at(20, 10));
  assert.ok(next.messages.length <= 100);
  assert.ok(next.messages.every((m) => m.timestamp <= at(20, 10) && m.timestamp >= at(13, 10)));
  assert.equal(new Set(next.messages.map((m) => m.id)).size, next.messages.length);
});
test('malformed stored reminders fail explicitly instead of erasing read history', () => {
  assert.throws(() => inbox.parseInbox('{'));
  assert.throws(() => inbox.parseInbox('{"cursor":0,"schedule":"x","messages":[{}]}'));
});
const date = (year, month, day) => new Date(year, month - 1, day, 12).getTime();

test('old local records and settings survive the body profile extension', () => {
  const record = { id: 'fixture-only', drinkType: 'water', amountMl: 250, timestamp: date(2026, 11, 20) };
  const old = { version: 1, entries: [record], settings: { weightKg: 63.45, dailyTargetMl: 2750, activity: 'aktif', displayName: 'Fixture', reminder: { enabled: true } } };
  const restored = hydration.sanitizeData(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(restored.entries, [record]);
  assert.equal(restored.settings.weightKg, 63.45);
  assert.equal(restored.settings.dailyTargetMl, 2750);
  assert.equal(restored.settings.reminder.enabled, true);
  assert.equal(restored.settings.reminder.intervalHours, 2);
  assert.equal(restored.settings.age, null);
  assert.equal(restored.settings.gender, null);
  assert.equal(restored.settings.exerciseFrequency, null);
  assert.equal(restored.settings.weightUnit, 'kg');
});

test('new body fields survive serialization and reject unsupported choices', () => {
  const settings = { gender: 'perempuan', age: 5, weightUnit: 'lbs', exerciseFrequency: 'rutin', weightKg: 15.25 };
  assert.deepEqual(hydration.sanitizeData({ settings }).settings, { ...hydration.DEFAULT_SETTINGS, ...settings });
  for (const age of [5, 70]) assert.equal(hydration.sanitizeData({ settings: { age } }).settings.age, age);
  for (const age of [4, 71, 20.5, '25', null]) assert.equal(hydration.sanitizeData({ settings: { age } }).settings.age, null);
  const invalid = hydration.sanitizeData({ settings: { gender: 'unknown', exerciseFrequency: 'daily', weightUnit: 'stone' } }).settings;
  assert.equal(invalid.gender, null);
  assert.equal(invalid.exerciseFrequency, null);
  assert.equal(invalid.weightUnit, 'kg');
});

test('Kg/Lbs conversion preserves real weight including small child weights', () => {
  for (const kg of [10, 15.25, 60, 63.45678, 350]) {
    assert.equal(body.isValidWeightKg(kg), true);
    assert.ok(Math.abs(body.weightToKg(body.weightFromKg(kg, 'lbs'), 'lbs') - kg) < 1e-10);
    assert.equal(body.weightToKg(body.weightFromKg(kg, 'kg'), 'kg'), kg);
  }
  for (const kg of [0, 9.99, 350.01, NaN, Infinity]) assert.equal(body.isValidWeightKg(kg), false);
  assert.equal(body.formatWeight(60, 'lbs'), '132.3');
});

test('month navigation normalizes January 31 and leap February safely', () => {
  const now = date(2028, 4, 10);
  const feb = periods.shiftPeriod(date(2028, 1, 31), 'month', 1, 1, now);
  assert.equal(feb, hydration.startOfMonth(date(2028, 2, 1)));
  assert.equal(periods.shiftPeriod(feb, 'month', 1, 1, now), hydration.startOfMonth(date(2028, 3, 1)));
  assert.equal(periods.shiftPeriod(date(2028, 3, 31), 'month', -1, 1, now), feb);
});

test('day, week and month next handlers cannot navigate beyond the current period', () => {
  const now = date(2026, 11, 27);
  for (const mode of ['day', 'week', 'month']) {
    for (const weekStart of [0, 1]) {
      const current = periods.periodStart(now, mode, weekStart);
      const previous = periods.shiftPeriod(now, mode, -1, weekStart, now);
      assert.ok(previous < current);
      assert.equal(periods.shiftPeriod(previous, mode, 1, weekStart, now), current);
      assert.equal(periods.shiftPeriod(current, mode, 1, weekStart, now), current);
      assert.equal(periods.shiftPeriod(current, mode, 20, weekStart, now), current);
    }
  }
});

test('weeks respect Sunday/Monday and date labels span both years', () => {
  const sunday = date(2026, 11, 29);
  assert.equal(new Date(periods.periodStart(sunday, 'week', 0)).getDate(), 29);
  assert.equal(new Date(periods.periodStart(sunday, 'week', 1)).getDate(), 23);
  assert.equal(periods.formatDateRange(date(2026, 12, 28), date(2027, 1, 3)), '28 Des 2026 – 3 Jan 2027');
});

test('all WMO conditions have Indonesian labels and day/night icons', () => {
  for (const code of [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]) {
    assert.ok(weather.weatherCondition(code).label);
    assert.notEqual(weather.weatherCondition(code).label, 'Kondisi belum dikenal');
  }
  assert.equal(weather.weatherCondition(0, true).icon, 'weather-sunny');
  assert.equal(weather.weatherCondition(0, false).icon, 'weather-night');
  assert.equal(weather.weatherCondition(999).label, 'Kondisi belum dikenal');
});

test('daily history chart accumulates intake and expands its Y axis beyond four liters', () => {
  assert.deepEqual(historyChart.cumulativeTotals([0, 250, 500, 1000]), [0, 0, 250, 750, 1750]);
  assert.deepEqual(historyChart.cumulativeTotals([]), [0]);
  assert.deepEqual(historyChart.dailyChartAxis(1750, 2500), {
    maxMl: 4000,
    ticksMl: [4000, 3000, 2000, 1000, 0],
  });
  assert.equal(historyChart.dailyChartAxis(4700, 2500).maxMl, 5000);
  assert.equal(historyChart.dailyChartAxis(5500, 2500).maxMl, 6000);
  assert.equal(historyChart.dailyChartAxis(7200, 2500).maxMl, 8000);
  assert.equal(historyChart.dailyChartAxis(3000, 8500).maxMl, 9000);
});

test('daily trend at 21:36 never moves a 21:00 entry to 24:00', () => {
  const from = new Date(2026, 10, 27, 0, 0).getTime();
  const to = new Date(2026, 10, 28, 0, 0).getTime();
  const now = new Date(2026, 10, 27, 21, 36).getTime();
  const recordedAt = new Date(2026, 10, 27, 21, 0).getTime();
  const future = new Date(2026, 10, 27, 23, 0).getTime();
  const points = historyChart.dailyHistoryTimeline([
    { timestamp: future, amountMl: 1000 },
    { timestamp: recordedAt, amountMl: 250 },
    { timestamp: recordedAt, amountMl: 250 },
  ], from, to, now);
  assert.deepEqual(points, [
    { timestamp: from, ml: 0 },
    { timestamp: recordedAt, ml: 500 },
    { timestamp: now, ml: 500 },
  ]);
  assert.ok(points.every((point) => point.timestamp <= now));
  assert.equal((points.at(-1).timestamp - from) / (to - from), 0.9);
  const complete = historyChart.dailyHistoryTimeline([{ timestamp: recordedAt, amountMl: 250 }], from, to, to + 1000);
  assert.deepEqual(complete.at(-1), { timestamp: to, ml: 250 });
  assert.deepEqual(historyChart.dailyHistoryTimeline([], from, to, now), [{ timestamp: from, ml: 0 }, { timestamp: now, ml: 0 }]);
});

test('sugar: water clears, unknown legacy stays unknown, valid levels round-trip', () => {
  const legacy = { id: 'a', drinkType: 'coffee', amountMl: 200, timestamp: date(2026, 1, 2) };
  const r = hydration.sanitizeData(JSON.parse(JSON.stringify({ entries: [legacy, { ...legacy, id: 'b', sugar: 'less' }, { ...legacy, id: 'c', drinkType: 'water', sugar: 'normal' }, { ...legacy, id: 'd', sugar: 'lots' }] })));
  assert.equal('sugar' in r.entries[0], false);
  assert.equal(r.entries[1].sugar, 'less');
  assert.equal('sugar' in r.entries[2], false);
  assert.equal('sugar' in r.entries[3], false);
  assert.equal(r.entries.length, 4);
  const switched = hydration.normalizeEntry({ ...r.entries[1], drinkType: 'water' });
  assert.equal('sugar' in switched, false);
  assert.deepEqual(hydration.sanitizeData(JSON.parse(JSON.stringify(r))).entries, r.entries);
});

test('date-aware targets: accepted bonus only on its day, dismissed ignored, invalid dropped', () => {
  const day = date(2026, 3, 10);
  const data = hydration.sanitizeData({ settings: { dailyTargetMl: 2500 }, stepTargets: {
    [hydration.dateKey(day)]: { status: 'accepted', bonusMl: 300, baseMl: 2000, steps: 6500, decidedAt: 1 },
    [hydration.dateKey(day + 86400000)]: { status: 'dismissed', bonusMl: 0, baseMl: 2500, steps: 4000, decidedAt: 1 },
    bad: { status: 'accepted', bonusMl: 300, baseMl: 2000 },
    '2026-03-01': { status: 'accepted', bonusMl: 9000, baseMl: 2000 },
  } });
  assert.equal(hydration.targetForDay(data, day), 2300);
  assert.equal(hydration.targetForDay(data, day + 86400000), 2500);
  assert.equal(Object.keys(data.stepTargets).length, 2);
});

test('step recommendation is conservative and capped', () => {
  assert.equal(activity.stepBonusMl(1999, 2500), 0);
  assert.equal(activity.stepBonusMl(4100, 2500), 200);
  assert.equal(activity.stepBonusMl(40000, 2500), 500);
  assert.equal(activity.stepBonusMl(40000, 4800), 200);
  assert.equal(activity.stepBonusMl(40000, 5000), 0);
  const acc = { status: 'accepted', bonusMl: 200, baseMl: 2500, steps: 4000, decidedAt: 1 };
  assert.equal(activity.pendingRecommendation(5000, 2500, acc), 0);
  assert.equal(activity.pendingRecommendation(6000, 2500, acc), 300);
  assert.equal(activity.pendingRecommendation(20000, 2500, { ...acc, status: 'dismissed' }), 0);
  assert.equal(activity.pendingRecommendation(6000, 3000, acc), 300, 'uses accepted base, not a changed manual base');
});

test('android foreground step sessions never overcount and reset per day', () => {
  let s = activity.sanitizeStepState({ date: '2026-03-10', steps: 1200 }, '2026-03-10');
  s = activity.startSession(s, '2026-03-10');
  s = activity.applyWatchReading(s, '2026-03-10', 30);
  s = activity.applyWatchReading(s, '2026-03-10', 80);
  assert.equal(s.steps, 1280);
  s = activity.startSession(s, '2026-03-10'); // resume: watcher restarts at 0
  s = activity.applyWatchReading(s, '2026-03-10', 10);
  assert.equal(s.steps, 1290);
  s = activity.applyWatchReading(s, '2026-03-11', 25);
  assert.equal(s.date, '2026-03-11');
  assert.equal(s.steps, 15);
  assert.equal(activity.sanitizeStepState({ date: '2026-03-10', steps: 500 }, '2026-03-11').steps, 0);
  assert.equal(activity.sanitizeStepState({ date: '2026-03-11', steps: -4 }, '2026-03-11').steps, 0);
});
test('Android background snapshots preserve the larger same-day count and roll over cleanly', () => {
  const current = { date: '2026-03-10', steps: 1250, lastSeen: null };
  assert.deepEqual(activity.mergeBackgroundStepCount(current, '2026-03-10', '2026-03-10', 1300), {
    date: '2026-03-10', steps: 1300, lastSeen: null,
  });
  assert.deepEqual(activity.mergeBackgroundStepCount(current, '2026-03-10', '2026-03-10', 1100), current);
  assert.deepEqual(activity.mergeBackgroundStepCount(current, '2026-03-11', '2026-03-10', 1800), {
    date: '2026-03-11', steps: 0, lastSeen: null,
  });
  assert.deepEqual(activity.mergeBackgroundStepCount(current, '2026-03-11', '2026-03-11', 125), {
    date: '2026-03-11', steps: 125, lastSeen: null,
  });
  assert.equal(activity.mergeBackgroundStepCount(current, '2026-03-10', '2026-03-10', NaN).steps, 1250);
});

test('family snapshot: 14 local days, zero days included, aggregates only', () => {
  const now = date(2026, 3, 20);
  const entries = [
    { id: '1', drinkType: 'tea', amountMl: 300, timestamp: now, sugar: 'normal' },
    { id: '2', drinkType: 'water', amountMl: 200, timestamp: now - 3600000 },
    { id: '3', drinkType: 'water', amountMl: 999, timestamp: now - 20 * 86400000 },
  ];
  const days = family.buildFamilyDays(entries, () => 2500, now);
  assert.equal(days.length, 14);
  assert.equal(days[13].date, '2026-03-20');
  assert.equal(days[13].totalMl, 500);
  assert.equal(days[0].date, '2026-03-07');
  assert.equal(days.filter((d) => d.totalMl === 0).length, 13);
  assert.equal(days[13].lastDrinkAt, new Date(now).toISOString());
  assert.deepEqual(Object.keys(days[0]).sort(), ['date', 'lastDrinkAt', 'targetMl', 'totalMl']);
  const after = family.buildFamilyDays(entries.slice(1), () => 2500, now);
  assert.notEqual(family.snapshotSignature('t', days), family.snapshotSignature('t', after));
  assert.equal(family.isValidUsername('Ab'), false);
  assert.equal(family.isValidUsername(family.normalizeUsername(' @Satria_01 ')), true);
});

test('demo family reducer: self, duplicate, cross request, reminder throttle', () => {
  let st = family.createDemoFamily(date(2026, 3, 20));
  assert.equal(st.dashboard.connections.length, 1);
  assert.equal(st.dashboard.connections[0].username, 'rina_ibu');
  assert.equal(st.dashboard.connections[0].status, 'accepted');
  assert.equal(st.dashboard.connections[0].sharingEnabled, true);
  assert.equal(st.dashboard.sharingEnabled, true);
  assert.ok(st.dashboard.connections[0].days.at(-1).lastDrinkAt);
  assert.equal(st.dashboard.pushEnabled, false);
  assert.ok(family.demoFamilyReduce(st, { action: 'request', username: 'satria_demo' }).error);
  assert.ok(family.demoFamilyReduce(st, { action: 'request', username: 'rina_ibu' }).error);
  let r = family.demoFamilyReduce(st, { action: 'request', username: 'nadia_adik', consentAcknowledged: true });
  assert.equal(r.state.dashboard.connections.find((c) => c.username === 'nadia_adik').status, 'pending');
  r = family.demoFamilyReduce(st, { action: 'remind', connectionId: 'demo-c1' }, 1000);
  assert.ok(!r.error);
  assert.ok(family.demoFamilyReduce(r.state, { action: 'remind', connectionId: 'demo-c1' }, 2000).error);
  assert.ok(family.demoFamilyReduce(st, { action: 'set_connection_consent', connectionId: 'demo-c1', enabled: true }).error);
  const disconnected = family.demoFamilyReduce(st, { action: 'disconnect', connectionId: 'demo-c1' }).state.dashboard;
  assert.equal(disconnected.connections.length, 0, 'disconnect removes pair-specific access');
  assert.ok(family.demoFamilyReduce({ ...st, dashboard: disconnected }, { action: 'remind', connectionId: 'demo-c1' }, 1000).error);
});

test('demo family username can be updated from Profile and is normalized', () => {
  const state = family.createDemoFamily(date(2026, 3, 20));
  const result = family.demoFamilyReduce(state, { action: 'set_profile', username: ' My_New_Name ' });
  assert.equal(result.error, undefined);
  assert.equal(result.state.dashboard.username, 'my_new_name');
  assert.equal(family.demoFamilyReduce(result.state, { action: 'set_profile', username: 'ab' }).state.dashboard.username, 'my_new_name');
});

test('incoming family requests require consent to accept and can be rejected', () => {
  const state = family.createDemoFamily(date(2026, 3, 20));
  const incoming = {
    ...state,
    dashboard: {
      ...state.dashboard,
      connections: [...state.dashboard.connections, {
        id: 'incoming-test', username: 'budi_ayah', direction: 'incoming', status: 'pending',
        mySharingConsent: false, peerSharingConsent: true, sharingEnabled: false, sharingLastDrinkTime: false,
        pushEnabled: false, days: [], syncedAt: null,
      }],
    },
  };
  assert.ok(family.demoFamilyReduce(incoming, { action: 'accept', connectionId: 'incoming-test' }).error);
  const accepted = family.demoFamilyReduce(incoming, { action: 'accept', connectionId: 'incoming-test', consentAcknowledged: true });
  const connection = accepted.state.dashboard.connections.find((c) => c.id === 'incoming-test');
  assert.equal(connection.status, 'accepted');
  assert.equal(connection.sharingEnabled, true);
  const rejected = family.demoFamilyReduce(incoming, { action: 'reject', connectionId: 'incoming-test' });
  assert.equal(rejected.state.dashboard.connections.some((c) => c.id === 'incoming-test'), false);
});

test('demo finance reconciles to Rp22.000 and simulates withdrawals idempotently', () => {
  let f = finance.createDemoFinance(date(2026, 3, 20));
  assert.equal(f.totalIdr, 22000);
  assert.equal(f.commissions.filter((c) => c.level === 1).reduce((s, c) => s + c.amountIdr, 0), 20000);
  assert.equal(f.commissions.filter((c) => c.level === 2).reduce((s, c) => s + c.amountIdr, 0), 2000);
  for (const c of f.commissions) assert.equal(c.amountIdr, finance.commissionFor(c.level, c.period));
  assert.deepEqual([finance.commissionFor(1, 1), finance.commissionFor(1, 2), finance.commissionFor(1, 12), finance.commissionFor(1, 13)], [10000, 5000, 5000, 0]);
  assert.deepEqual([finance.commissionFor(2, 1), finance.commissionFor(2, 6), finance.commissionFor(2, 7)], [2000, 2000, 0]);
  assert.equal(f.availableIdr, 17000);
  assert.ok(finance.demoFinanceReduce(f, { action: 'request', simulationAcknowledged: true, amountIdr: 999, bank: 'Bank Contoh A', accountLast4: '1234' }).error);
  assert.ok(finance.demoFinanceReduce(f, { action: 'request', simulationAcknowledged: true, amountIdr: 17001, bank: 'Bank Contoh A', accountLast4: '1234' }).error);
  const req = { action: 'request', simulationAcknowledged: true, requestId: 'r1', amountIdr: 7000, bank: 'Bank Contoh A', accountLast4: '4321' };
  f = finance.demoFinanceReduce(f, req).finance;
  f = finance.demoFinanceReduce(f, req).finance;
  assert.equal(f.reservedIdr, 7000);
  assert.equal(f.availableIdr, 10000);
  f = finance.demoFinanceReduce(f, { action: 'fail', simulationAcknowledged: true, withdrawalId: 'r1' }).finance;
  assert.equal(f.availableIdr, 17000);
  assert.ok(finance.demoFinanceReduce(f, { action: 'succeed', simulationAcknowledged: true, withdrawalId: 'r1' }).error);
  assert.equal(finance.maskAccount('4321'), '•••• 4321');
});

test('dismissing a higher tier keeps the earlier accepted bonus and silences the day', () => {
  const acc = { status: 'accepted', bonusMl: 200, baseMl: 2500, steps: 4000, decidedAt: 1 };
  const next = activity.dismissDecision(acc, 2500, 8000, 2);
  assert.equal(next.status, 'accepted');
  assert.equal(next.bonusMl, 200);
  assert.equal(next.suppressed, true);
  assert.equal(activity.pendingRecommendation(20000, 2500, next), 0);
  const day = date(2026, 4, 1);
  const data = hydration.sanitizeData(JSON.parse(JSON.stringify({ stepTargets: { [hydration.dateKey(day)]: next } })));
  assert.equal(data.stepTargets[hydration.dateKey(day)].suppressed, true);
  assert.equal(hydration.targetForDay(data, day), 2700);
  const fresh = activity.dismissDecision(undefined, 2500, 4000, 3);
  assert.equal(fresh.status, 'dismissed');
  assert.equal(activity.pendingRecommendation(9000, 2500, fresh), 0);
});

test('weekly insight uses date-aware per-day targets', () => {
  const insights = require(path.join(output, 'insights.js'));
  const mon = date(2026, 3, 2);
  const entries = [0, 1].map((i) => ({ id: String(i), drinkType: 'water', amountMl: 2700, timestamp: mon + i * 86400000 }));
  const targetFor = (t) => (hydration.startOfDay(t) === hydration.startOfDay(mon) ? 3000 : 2500);
  const w = insights.weeklyInsight(entries, targetFor, 1, mon + 3 * 86400000);
  assert.equal(w.daysMet, 1);
  const flat = insights.weeklyInsight(entries, 2500, 1, mon + 3 * 86400000);
  assert.equal(flat.daysMet, 2);
  assert.ok(w.avgTarget > flat.avgTarget);
});
