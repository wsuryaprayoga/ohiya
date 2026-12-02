import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseWeatherArchivePayload,
  parseWeatherDate,
  validWeatherRange,
} from '../src/lib/weather-history.ts';

test('weather archive accepts a maximum 31-day valid date range', () => {
  assert.equal(validWeatherRange('2026-04-01', '2026-05-01'), true);
  assert.equal(validWeatherRange('2026-04-01', '2026-05-02'), false);
  assert.equal(validWeatherRange('2026-04-02', '2026-04-01'), false);
  assert.equal(validWeatherRange('2026-02-30', '2026-03-01'), false);
  assert.equal(parseWeatherDate('2024-02-29')?.value, '2024-02-29');
  assert.equal(parseWeatherDate('2025-02-29'), null);
});

test('weather archive matches valid daily values and keeps missing weather null', () => {
  const days = parseWeatherArchivePayload({
    daily: {
      time: ['2026-04-01', '2026-04-02'],
      temperature_2m_mean: [30.5, null],
      weather_code: [61, null],
    },
  }, '2026-04-01', '2026-04-02');
  assert.deepEqual(days, [
    { date: '2026-04-01', meanTemperatureC: 30.5, weatherCode: 61 },
    { date: '2026-04-02', meanTemperatureC: null, weatherCode: null },
  ]);
});

test('weather archive rejects out-of-range, duplicate and malformed provider responses', () => {
  const payload = (time, temperatures = [20], codes = [0]) => ({
    daily: { time, temperature_2m_mean: temperatures, weather_code: codes },
  });
  assert.throws(() => parseWeatherArchivePayload(payload(['2026-04-03']), '2026-04-01', '2026-04-02'));
  assert.throws(() => parseWeatherArchivePayload(payload(['2026-04-01', '2026-04-01'], [20, 21], [0, 1]), '2026-04-01', '2026-04-02'));
  assert.throws(() => parseWeatherArchivePayload(payload(['2026-04-01'], [Infinity]), '2026-04-01', '2026-04-02'));
  assert.throws(() => parseWeatherArchivePayload(payload(['2026-04-01'], [20], [100]), '2026-04-01', '2026-04-02'));
  assert.throws(() => parseWeatherArchivePayload({ daily: { time: [], temperature_2m_mean: [20], weather_code: [] } }, '2026-04-01', '2026-04-02'));
});
