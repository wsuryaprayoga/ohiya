import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  directCommission, networkCommission, isActiveLogger, jakartaDate, monthSeries,
  nextSubscriptionEnd, validActivityDate,
} from '../src/lib/duta-rules.ts';

test('direct commission applies once in month 1, then only months 2–12', () => {
  assert.equal(directCommission(1), 10_000);
  for (let month = 2; month <= 12; month++) assert.equal(directCommission(month), 5_000);
  for (const invalid of [-1, 0, 1.5, 12.5, 13, 24, NaN]) assert.equal(directCommission(invalid), 0);
  assert.equal(Array.from({ length: 14 }, (_, i) => directCommission(i + 1)).reduce((a, b) => a + b), 65_000);
});

test('second level earns Rp2,000 only for subscribed months 1–6', () => {
  for (let month = 1; month <= 6; month++) assert.equal(networkCommission(month), 2_000);
  for (const invalid of [-1, 0, 1.5, 7, 12, NaN]) assert.equal(networkCommission(invalid), 0);
  assert.equal(Array.from({ length: 12 }, (_, i) => networkCommission(i + 1)).reduce((a, b) => a + b), 12_000);
});

test('seven-day recording window includes today and preceding six days in WIB', () => {
  const now = new Date('2026-11-27T18:00:00Z'); // Nov 28 in Jakarta
  assert.equal(jakartaDate(now), '2026-11-28');
  for (const day of ['2026-11-22', '2026-11-27', '2026-11-28']) assert.equal(isActiveLogger(day, now), true);
  for (const day of [null, '2026-11-21', '2026-11-29', '2026-02-30', 'bad']) assert.equal(isActiveLogger(day, now), false);
});

test('latest date accepts only real past/present calendar dates and null', () => {
  const now = new Date('2026-11-27T10:00:00Z');
  for (const day of [null, '2026-11-27', '2024-02-29']) assert.equal(validActivityDate(day, now), true);
  for (const day of ['2026-11-28', '2026-02-29', '2026-13-01', '2026-1-01']) assert.equal(validActivityDate(day, now), false);
});

test('subscription lasts one calendar month with month-end clamping', () => {
  assert.equal(nextSubscriptionEnd(new Date('2026-01-31T08:30:00Z')).toISOString(), '2026-02-28T08:30:00.000Z');
  assert.equal(nextSubscriptionEnd(new Date('2028-01-31T08:30:00Z')).toISOString(), '2028-02-29T08:30:00.000Z');
  assert.equal(nextSubscriptionEnd(new Date('2026-12-27T08:30:00Z')).toISOString(), '2027-01-27T08:30:00.000Z');
});

test('monthly chart counts new Duta conversions, handles year boundaries and WIB', () => {
  const now = new Date('2027-01-15T12:00:00Z');
  const recruits = [new Date('2026-11-01T00:00:00Z'), new Date('2026-12-31T18:00:00Z')];
  const network = [new Date('2026-12-01T00:00:00Z'), new Date('2026-10-31T16:00:00Z')];
  assert.deepEqual(monthSeries(3, now, recruits, network), [
    { month: '2026-11', recruits: 1, network: 0 },
    { month: '2026-12', recruits: 0, network: 1 },
    { month: '2027-01', recruits: 1, network: 0 },
  ]);
  assert.equal(monthSeries(12, now, [], []).length, 12);
  assert.ok(monthSeries(6, now, [], []).every((p) => p.recruits === 0 && p.network === 0));
});
