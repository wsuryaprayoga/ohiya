export interface DailyHistoricalWeatherRecord {
  date: string;
  meanTemperatureC: number | null;
  weatherCode: number | null;
}

export function parseWeatherDate(value: unknown): { value: string; timestamp: number } | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
    ? { value, timestamp }
    : null;
}

export function validWeatherRange(startDate: string, endDate: string): boolean {
  const start = parseWeatherDate(startDate);
  const end = parseWeatherDate(endDate);
  return Boolean(start && end && end.timestamp >= start.timestamp &&
    (end.timestamp - start.timestamp) / 86400000 < 31);
}

export function parseWeatherArchivePayload(
  payload: unknown,
  startDate: string,
  endDate: string,
): DailyHistoricalWeatherRecord[] {
  const start = parseWeatherDate(startDate);
  const end = parseWeatherDate(endDate);
  if (!start || !end || !validWeatherRange(startDate, endDate) || !payload || typeof payload !== 'object') {
    throw new Error('Invalid historical weather range or payload');
  }
  const daily = (payload as { daily?: unknown }).daily;
  if (!daily || typeof daily !== 'object') throw new Error('Invalid historical weather response');
  const values = daily as { time?: unknown; temperature_2m_mean?: unknown; weather_code?: unknown };
  const times = values.time;
  const temperatures = values.temperature_2m_mean;
  const codes = values.weather_code;
  if (!Array.isArray(times) || !Array.isArray(temperatures) || !Array.isArray(codes) ||
    times.length !== temperatures.length || times.length !== codes.length || times.length > 31) {
    throw new Error('Invalid historical weather response');
  }
  const seen = new Set<string>();
  return times.map((date, index) => {
    const key = parseWeatherDate(date);
    if (!key || key.timestamp < start.timestamp || key.timestamp > end.timestamp || seen.has(key.value)) {
      throw new Error('Invalid historical weather date');
    }
    seen.add(key.value);
    const temperature = temperatures[index];
    const code = codes[index];
    const meanTemperatureC = temperature == null
      ? null
      : typeof temperature === 'number' && Number.isFinite(temperature) && temperature >= -100 && temperature <= 70
        ? temperature
        : undefined;
    const weatherCode = code == null
      ? null
      : typeof code === 'number' && Number.isInteger(code) && code >= 0 && code <= 99
        ? code
        : undefined;
    if (meanTemperatureC === undefined || weatherCode === undefined) {
      throw new Error('Invalid historical weather measurements');
    }
    return { date: key.value, meanTemperatureC, weatherCode };
  });
}
