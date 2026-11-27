// Pure logic regressions, without React Native or a signed-in browser.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const output = fs.mkdtempSync(path.join(os.tmpdir(), 'ohiya-logic-'));
for (const name of ['hydration', 'body-profile', 'periods', 'weather', 'history-chart']) {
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
