export type WeatherIcon = 'weather-sunny' | 'weather-night' | 'weather-partly-cloudy' | 'weather-night-partly-cloudy' | 'weather-cloudy' | 'weather-fog' | 'weather-rainy' | 'weather-pouring' | 'weather-snowy' | 'weather-lightning-rainy' | 'weather-cloudy-alert';

/** WMO weather interpretation codes supplied by Open-Meteo. */
export function weatherCondition(code: number, isDay = true): { label: string; icon: WeatherIcon } {
  if (code === 0) return { label: 'Cerah', icon: isDay ? 'weather-sunny' : 'weather-night' };
  if (code === 1 || code === 2) return { label: code === 1 ? 'Cerah berawan' : 'Berawan sebagian', icon: isDay ? 'weather-partly-cloudy' : 'weather-night-partly-cloudy' };
  if (code === 3) return { label: 'Berawan', icon: 'weather-cloudy' };
  if (code === 45 || code === 48) return { label: 'Berkabut', icon: 'weather-fog' };
  if ([51, 53, 55, 56, 57].includes(code)) return { label: 'Gerimis', icon: 'weather-rainy' };
  if ([61, 63, 66, 67, 80, 81].includes(code)) return { label: 'Hujan', icon: 'weather-rainy' };
  if ([65, 82].includes(code)) return { label: 'Hujan lebat', icon: 'weather-pouring' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: 'Bersalju', icon: 'weather-snowy' };
  if ([95, 96, 99].includes(code)) return { label: 'Hujan petir', icon: 'weather-lightning-rainy' };
  return { label: 'Kondisi belum dikenal', icon: 'weather-cloudy-alert' };
}
