import { Router, type IRouter } from "express";
import {
  GetHistoricalWeatherBody, GetHistoricalWeatherResponse,
  GetLocalWeatherBody, GetLocalWeatherResponse,
} from "@workspace/api-zod";
import { parseWeatherArchivePayload, parseWeatherDate, validWeatherRange } from "../lib/weather-history";

const router: IRouter = Router();
let windowStart = 0;
let requests = 0;
let active = 0;
let geocodeQueue: Promise<unknown> = Promise.resolve();
let lastGeocodeAt = 0;

/** Nominatim's public service permits at most one request per second. */
function cityAt(latitude: number, longitude: number): Promise<string | null> {
  const run = async () => {
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, 1100 - (Date.now() - lastGeocodeAt))));
    lastGeocodeAt = Date.now();
    try {
      const url = new URL("https://nominatim.openstreetmap.org/reverse");
      url.search = new URLSearchParams({ lat: String(latitude), lon: String(longitude), format: "jsonv2", zoom: "10", "accept-language": "id" }).toString();
      const response = await fetch(url, {
        headers: { "User-Agent": "OhiyaHydration/1.0 (foreground city and weather lookup)", Accept: "application/json" },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return null;
      const result = await response.json() as { address?: Record<string, unknown> };
      const address = result.address;
      const city = address?.city ?? address?.town ?? address?.municipality ?? address?.county ?? address?.village;
      return typeof city === "string" && city.length > 0 ? city : null;
    } catch {
      return null;
    }
  };
  const pending = geocodeQueue.then(run, run);
  geocodeQueue = pending.then(() => undefined, () => undefined);
  return pending;
}

router.post("/weather", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const parsed = GetLocalWeatherBody.strict().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Koordinat lokasi tidak valid." });
    return;
  }
  const now = Date.now();
  if (now - windowStart >= 60_000) {
    windowStart = now;
    requests = 0;
  }
  // Bounded concurrency and a shared quota protect the public provider.
  if (requests >= 30 || active >= 4) {
    res.setHeader("Retry-After", "60");
    res.status(429).json({ error: "Permintaan cuaca sedang ramai. Coba lagi dalam satu menit." });
    return;
  }
  requests++;
  active++;
  // Approximate location only (~1 km). Never log bodies, upstream URLs or coordinates.
  const latitude = Math.round(parsed.data.latitude * 100) / 100;
  const longitude = Math.round(parsed.data.longitude * 100) / 100;
  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({
      latitude: String(latitude), longitude: String(longitude),
      current: "temperature_2m,relative_humidity_2m,weather_code,is_day",
      timeformat: "unixtime",
    }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("weather_provider");
    const payload = await response.json() as { current?: Record<string, unknown> };
    const c = payload.current;
    if (!c || !["temperature_2m", "relative_humidity_2m", "weather_code", "time", "is_day"].every((k) => typeof c[k] === "number" && Number.isFinite(c[k]))) {
      throw new Error("weather_response");
    }
    const humidity = c.relative_humidity_2m as number;
    if (humidity < 0 || humidity > 100 || !Number.isInteger(c.weather_code)) throw new Error("weather_response");
    const city = await cityAt(latitude, longitude);
    const weather = GetLocalWeatherResponse.parse({
      city,
      temperatureC: c.temperature_2m,
      humidityPercent: humidity,
      weatherCode: c.weather_code,
      isDay: c.is_day === 1,
      observedAt: new Date((c.time as number) * 1000).toISOString(),
      fetchedAt: new Date().toISOString(),
    });
    res.json(weather);
  } catch {
    // Deliberately omit error objects: fetch errors can contain private coordinates.
    req.log.warn("Weather lookup failed");
    res.status(503).json({ error: "Cuaca belum tersedia. Periksa koneksi lalu coba lagi." });
  } finally {
    active--;
  }
});

router.post("/weather/history", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const parsed = GetHistoricalWeatherBody.strict().safeParse(req.body);
  const rawStart = req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>).startDate : null;
  const rawEnd = req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>).endDate : null;
  const start = parseWeatherDate(rawStart);
  const end = parseWeatherDate(rawEnd);
  if (!parsed.success || !start || !end || !validWeatherRange(start.value, end.value)) {
    res.status(400).json({ error: "Koordinat atau rentang tanggal cuaca tidak valid." });
    return;
  }

  const now = Date.now();
  if (now - windowStart >= 60_000) {
    windowStart = now;
    requests = 0;
  }
  if (requests >= 30 || active >= 4) {
    res.setHeader("Retry-After", "60");
    res.status(429).json({ error: "Permintaan cuaca sedang ramai. Coba lagi dalam satu menit." });
    return;
  }
  requests++;
  active++;
  const latitude = Math.round(parsed.data.latitude * 100) / 100;
  const longitude = Math.round(parsed.data.longitude * 100) / 100;
  try {
    const url = new URL("https://archive-api.open-meteo.com/v1/archive");
    url.search = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      start_date: start.value,
      end_date: end.value,
      daily: "temperature_2m_mean,weather_code",
      timezone: "auto",
    }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error("historical_weather_provider");
    const payload = await response.json();
    const days = parseWeatherArchivePayload(payload, start.value, end.value);
    const validated = GetHistoricalWeatherResponse.parse({ days });
    res.json({
      days: validated.days.map((day) => ({
        ...day,
        date: day.date.toISOString().slice(0, 10),
      })),
    });
  } catch {
    // Deliberately omit error objects: fetch errors can contain private coordinates.
    req.log.warn("Historical weather lookup failed");
    res.status(503).json({ error: "Riwayat cuaca belum tersedia. Coba lagi nanti." });
  } finally {
    active--;
  }
});

export default router;
