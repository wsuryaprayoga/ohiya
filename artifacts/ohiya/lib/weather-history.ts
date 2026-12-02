export interface ApproximateWeatherLocation {
  latitude: number;
  longitude: number;
}

const LOCATION_KEY_PREFIX = 'ohiya:v1:weather-location:';

export function weatherLocationKeyFor(userId: string): string {
  return `${LOCATION_KEY_PREFIX}${userId}`;
}

export function roundApproximateWeatherLocation(latitude: number, longitude: number): ApproximateWeatherLocation | null {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
  return {
    latitude: Math.round(latitude * 100) / 100,
    longitude: Math.round(longitude * 100) / 100,
  };
}

export function parseSavedWeatherLocation(raw: string | null): ApproximateWeatherLocation | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (Object.keys(value).length !== 2 || !Object.hasOwn(value, 'latitude') || !Object.hasOwn(value, 'longitude')) return null;
    if (typeof value.latitude !== 'number' || typeof value.longitude !== 'number') return null;
    const rounded = roundApproximateWeatherLocation(value.latitude, value.longitude);
    if (!rounded || rounded.latitude !== value.latitude || rounded.longitude !== value.longitude) return null;
    return rounded;
  } catch {
    return null;
  }
}
