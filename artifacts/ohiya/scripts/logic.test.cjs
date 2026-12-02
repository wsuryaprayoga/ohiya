// Pure logic regressions, without React Native or a signed-in browser.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const output = fs.mkdtempSync(path.join(os.tmpdir(), 'ohiya-logic-'));
for (const name of ['hydration', 'hydration-knowledge', 'body-profile', 'periods', 'weather', 'weather-history', 'history-chart', 'insights', 'activity', 'activity-insights', 'family', 'finance', 'reminder-inbox', 'display-summaries', 'goal-celebration', 'achievements']) {
  const input = fs.readFileSync(path.join(__dirname, '..', 'lib', `${name}.ts`), 'utf8');
  const compiled = ts.transpileModule(input, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  fs.writeFileSync(path.join(output, `${name}.js`), compiled.outputText);
}
after(() => fs.rmSync(output, { recursive: true, force: true }));
const hydration = require(path.join(output, 'hydration.js'));
const knowledge = require(path.join(output, 'hydration-knowledge.js'));
const body = require(path.join(output, 'body-profile.js'));
const periods = require(path.join(output, 'periods.js'));
const weather = require(path.join(output, 'weather.js'));
const historyChart = require(path.join(output, 'history-chart.js'));
const activity = require(path.join(output, 'activity.js'));
const activityInsights = require(path.join(output, 'activity-insights.js'));
const weatherHistory = require(path.join(output, 'weather-history.js'));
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
  assert.match(hydration.hydrationStatusMessage('low'), /Minuman tercatat/);
  assert.match(hydration.hydrationStatusMessage('mid'), /target pilihanmu/);
  assert.equal(hydration.hydrationStatusMessage('good'), 'Target harian tercapai. Pertahankan!');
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
  assert.deepEqual(hydration.sanitizeData({ settings }).settings, { ...hydration.DEFAULT_SETTINGS, ...settings, dailyTargetMl: 1450, targetMode: 'akg' });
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

test('legacy step decisions stay stored but never modify the AKG or manual daily target', () => {
  const day = date(2026, 3, 10);
  const data = hydration.sanitizeData({ settings: { dailyTargetMl: 2500 }, stepTargets: {
    [hydration.dateKey(day)]: { status: 'accepted', bonusMl: 300, baseMl: 2000, steps: 6500, decidedAt: 1 },
    [hydration.dateKey(day + 86400000)]: { status: 'dismissed', bonusMl: 0, baseMl: 2500, steps: 4000, decidedAt: 1 },
    bad: { status: 'accepted', bonusMl: 300, baseMl: 2000 },
    '2026-03-01': { status: 'accepted', bonusMl: 9000, baseMl: 2000 },
  } });
  assert.equal(hydration.targetForDay(data, day), 2500);
  assert.equal(hydration.targetForDay(data, day + 86400000), 2500);
  assert.equal(Object.keys(data.stepTargets).length, 2);
});

test('progressive walking context uses product bands without a ml modifier', () => {
  assert.equal(knowledge.walkingContext(null).band, 'unknown');
  assert.equal(knowledge.walkingContext(NaN).band, 'unknown');
  for (const [steps, band] of [[0, '0–2.000'], [2000, '0–2.000'], [2001, '2.001–5.000'], [5000, '2.001–5.000'], [5001, '5.001–10.000'], [10000, '5.001–10.000'], [10001, '>10.000']]) {
    const result = knowledge.walkingContext(steps);
    assert.equal(result.band, band);
    assert.equal(result.targetMl, undefined);
    assert.equal(result.bonusMl, undefined);
  }
  assert.equal(activity.stepBonusMl, undefined);
  assert.equal(hydration.suggestedTarget, undefined);
  assert.equal(knowledge.hotWeatherContext(null), null);
  assert.equal(knowledge.hotWeatherContext(29.9), null);
  assert.match(knowledge.hotWeatherContext(30), /tidak dinaikkan otomatis/);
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

test('daily step archive keeps measured dates only and rejects invalid, future, and expired records', () => {
  const today = '2026-04-20';
  const archive = activity.sanitizeStepHistory([
    { date: '2026-04-18', steps: 4200 },
    { date: '2026-04-19', steps: 0 },
    { date: '2026-04-18', steps: 4300 },
    { date: '2026-04-21', steps: 1000 },
    { date: '2025-12-01', steps: 9000 },
    { date: '2026-04-19', steps: -1 },
    { date: '2026-13-01', steps: 100 },
    { date: '2026-04-17', steps: 1_000_001 },
    null,
  ], today);
  assert.deepEqual(archive, [
    { date: '2026-04-18', steps: 4300 },
    { date: '2026-04-19', steps: 0 },
  ]);
  assert.deepEqual(activity.upsertStepDay(archive, '2026-04-20', 850, today), [
    { date: '2026-04-18', steps: 4300 },
    { date: '2026-04-19', steps: 0 },
    { date: '2026-04-20', steps: 850 },
  ]);
});

test('approximate weather locations are rounded before local persistence and reject invalid precision', () => {
  const rounded = weatherHistory.roundApproximateWeatherLocation(-6.2088, 106.8456);
  assert.deepEqual(rounded, { latitude: -6.21, longitude: 106.85 });
  const saved = JSON.stringify(rounded);
  assert.deepEqual(weatherHistory.parseSavedWeatherLocation(saved), rounded);
  assert.equal(weatherHistory.parseSavedWeatherLocation(JSON.stringify({ latitude: -6.2088, longitude: 106.8456 })), null);
  assert.equal(weatherHistory.parseSavedWeatherLocation(JSON.stringify({ latitude: -6.21, longitude: 106.85, city: 'Jakarta' })), null);
  assert.equal(weatherHistory.parseSavedWeatherLocation(JSON.stringify({ latitude: 91, longitude: 106.85 })), null);
  assert.equal(weatherHistory.parseSavedWeatherLocation('{'), null);
});

test('activity-and-drink categories use matched completed days, aligned weather, and no step counts in output', () => {
  assert.equal(activityInsights.intakeCategoryForRatio(0.499), 'kurang');
  assert.equal(activityInsights.intakeCategoryForRatio(0.5), 'sedang');
  assert.equal(activityInsights.intakeCategoryForRatio(0.999), 'sedang');
  assert.equal(activityInsights.intakeCategoryForRatio(1), 'target');
  assert.equal(activityInsights.intakeCategoryForRatio(Infinity), null);
  const start = date(2026, 4, 6);
  const day = (offset) => hydration.dateKey(date(2026, 4, 6 + offset));
  const entries = [
    { id: '1', drinkType: 'water', amountMl: 1200, timestamp: date(2026, 4, 6, 12) },
    { id: '2', drinkType: 'water', amountMl: 1200, timestamp: date(2026, 4, 7, 12) },
    { id: '3', drinkType: 'tea', amountMl: 2500, timestamp: date(2026, 4, 8, 12) },
    { id: '4', drinkType: 'water', amountMl: 2000, timestamp: date(2026, 4, 9, 12) },
    { id: '5', drinkType: 'water', amountMl: 2000, timestamp: date(2026, 4, 10, 12) },
    { id: '7', drinkType: 'water', amountMl: 2500, timestamp: date(2026, 4, 11, 12) },
    { id: '6', drinkType: 'water', amountMl: 2500, timestamp: date(2026, 4, 13, 12) },
  ];
  const steps = [
    { date: day(0), steps: 1000 }, { date: day(1), steps: 1500 },
    { date: day(2), steps: 6000 }, { date: day(3), steps: 6500 },
    { date: day(4), steps: 3000 }, { date: day(5), steps: 7000 }, { date: day(7), steps: 7000 },
  ];
  const weatherDays = [
    { date: day(0), meanTemperatureC: 31, weatherCode: 61 },
    { date: day(1), meanTemperatureC: 30, weatherCode: 61 },
    { date: day(2), meanTemperatureC: 28, weatherCode: 0 },
    { date: day(3), meanTemperatureC: 26, weatherCode: 0 },
    { date: day(4), meanTemperatureC: 29, weatherCode: 3 },
    { date: day(6), meanTemperatureC: 31, weatherCode: 0 },
    { date: day(7), meanTemperatureC: 31, weatherCode: 0 },
  ];
  const result = activityInsights.activityWeatherInsight({
    steps, entries, weather: weatherDays, targetFor: () => 2500,
    startDate: '2026-04-06', endDate: '2026-04-13', now: start + 7 * 86400000,
  });
  assert.equal(result.matchedDays, 5);
  assert.deepEqual(result.groups.map((group) => [group.key, group.intakeCategory, group.matchedDays]), [
    ['lighter', 'kurang', 2],
    ['more', 'sedang', 2],
  ]);
  assert.equal(result.groups[0].commonWeather, 'Hujan');
  assert.equal(result.groups[0].averageTemperatureC, 30.5);
  assert.equal('steps' in result.groups[0], false);
  const missing = activityInsights.activityWeatherInsight({
    steps: steps.slice(0, 2), entries: entries.slice(0, 2), weather: weatherDays.slice(0, 2),
    targetFor: () => 2500, startDate: '2026-04-06', endDate: '2026-04-12', now: start + 7 * 86400000,
  });
  assert.deepEqual(missing, { matchedDays: 2, groups: [] });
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

test('legacy user-accepted step decisions remain stored but stop changing target values', () => {
  const next = { status: 'accepted', bonusMl: 200, baseMl: 2500, steps: 4000, decidedAt: 1, suppressed: true };
  const day = date(2026, 4, 1);
  const data = hydration.sanitizeData(JSON.parse(JSON.stringify({ stepTargets: { [hydration.dateKey(day)]: next } })));
  assert.equal(data.stepTargets[hydration.dateKey(day)].suppressed, true);
  assert.equal(hydration.targetForDay(data, day), 2500);
  assert.equal(hydration.targetForDay(data, day + 86400000), data.settings.dailyTargetMl);
});

test('AKG target migration replaces eligible old targets and preserves explicit manual overrides', () => {
  const migrated = hydration.sanitizeData({ settings: { age: 30, gender: 'perempuan', dailyTargetMl: 3000 } });
  assert.equal(migrated.settings.dailyTargetMl, 2350);
  assert.equal(migrated.settings.targetMode, 'akg');
  const updated = knowledge.applyAkgTargetSettings(migrated.settings, { age: 70 });
  assert.equal(updated.dailyTargetMl, 1550);
  assert.equal(updated.targetMode, 'akg');
  const manual = knowledge.applyAkgTargetSettings(updated, { dailyTargetMl: 2000 });
  assert.equal(manual.dailyTargetMl, 2000);
  assert.equal(manual.targetMode, 'custom');
  assert.equal(knowledge.applyAkgTargetSettings(manual, { age: 60 }).dailyTargetMl, 2000);
  const reset = knowledge.applyAkgTargetSettings(manual, { targetMode: 'akg' });
  assert.equal(reset.dailyTargetMl, 1550);
  assert.equal(reset.targetMode, 'akg');
  const missingGender = knowledge.applyAkgTargetSettings(reset, { gender: null });
  assert.equal(missingGender.dailyTargetMl, 1550);
  assert.equal(missingGender.targetMode, 'custom');
  const child = hydration.sanitizeData({ settings: { age: 9, dailyTargetMl: 2500 } });
  assert.equal(child.settings.dailyTargetMl, 1650);
  assert.equal(child.settings.targetMode, 'akg');
});

test('AKG maps every exact age boundary to total water, never a beverage target', () => {
  for (const [age, male, female] of [
    [1, 1150, 1150], [3, 1150, 1150], [4, 1450, 1450], [6, 1450, 1450],
    [7, 1650, 1650], [9, 1650, 1650], [10, 1850, 1850], [12, 1850, 1850],
    [13, 2100, 2100], [15, 2100, 2100], [16, 2300, 2150], [18, 2300, 2150],
    [19, 2500, 2350], [29, 2500, 2350], [30, 2500, 2350], [49, 2500, 2350],
    [50, 2500, 2350], [64, 2500, 2350], [65, 1800, 1550], [80, 1800, 1550], [81, 1600, 1400],
  ]) {
    assert.equal(knowledge.akgWaterReference(age, 'laki-laki').ml, male, `male age ${age}`);
    assert.equal(knowledge.akgWaterReference(age, 'perempuan').ml, female, `female age ${age}`);
  }
  assert.equal(knowledge.akgWaterReference(25, null), null);
  assert.equal(knowledge.akgWaterReference(null, 'laki-laki'), null);
  assert.equal(knowledge.akgWaterReference(-1, 'laki-laki'), null);
  assert.equal(knowledge.akgWaterReference(9, null).ml, 1650);
  assert.equal(knowledge.akgWaterReference(25, 'perempuan').metric, 'total_water_adequate_intake');
  assert.equal(knowledge.AKG_WATER[0].maleMl, 700);
  assert.equal(knowledge.AKG_WATER[1].femaleMl, 900);
});

test('weekly insights disclose missing days instead of treating missing logs as no intake', () => {
  const insights = require(path.join(output, 'insights.js'));
  const mon = date(2026, 4, 4);
  const entries = [{ id: 'one', drinkType: 'water', amountMl: 1500, timestamp: mon + 12 * 3600000 }];
  const w = insights.weeklyInsight(entries, 2500, 1, mon);
  assert.equal(w.recordedDays, 1);
  assert.equal(w.daysElapsed, 7);
  assert.equal(w.avgDaily, 1500);
  assert.equal(w.score, 60);
  assert.ok(w.recommendations.every((r) => !/Tambahkan sekitar|gelas kecil setiap hari|dehidrasi/.test(r)));
  assert.match(w.recommendations[0], /Hari tanpa catatan/);
  const empty = insights.weeklyInsight([], 2500, 1, mon);
  assert.equal(empty.score, null);
  assert.equal(empty.recordedDays, 0);
  assert.deepEqual(empty.recommendations, []);
});

test('weekly average drink gap uses same-day pairs and reports the most common clock window', () => {
  const insights = require(path.join(output, 'insights.js'));
  const monday = date(2026, 4, 6);
  const at = (dayOffset, hour, minute = 0) => monday + dayOffset * 86400000 - 12 * 3600000 + hour * 3600000 + minute * 60000;
  const entries = [
    [0, 8, 15], [0, 10, 45],
    [1, 9, 0], [1, 12, 0],
    [2, 8, 45], [2, 10, 15],
    [3, 23, 0], [4, 0, 30],
  ].map(([day, hour, minute], i) => ({
    id: String(i), drinkType: 'water', amountMl: 200,
    timestamp: at(day, hour, minute),
  }));
  const week = insights.weeklyInsight(entries, 2500, 1, monday);
  assert.equal(week.gapCount, 3, 'ignore pairs that cross local midnight');
  assert.equal(week.avgGapHours, 7 / 3);
  assert.deepEqual(week.commonGapWindow, { fromHour: 8, toHour: 10, count: 2 });

  const oneEntry = insights.weeklyInsight([entries[0]], 2500, 1, monday);
  assert.equal(oneEntry.avgGapHours, null);
  assert.equal(oneEntry.commonGapWindow, null);
  assert.equal(oneEntry.gapCount, 0);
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
