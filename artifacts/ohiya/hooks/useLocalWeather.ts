import { useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useGetLocalWeather } from '@workspace/api-client-react';
import { useHydration } from '@/context/HydrationContext';
import { roundApproximateWeatherLocation, weatherLocationKeyFor } from '@/lib/weather-history';

export function useLocalWeather() {
  const { setAnalyticsCity, userId } = useHydration();
  // Keep the native hook inert on web; browsers use navigator.geolocation.
  const [permission, requestPermission] = Location.useForegroundPermissions({ get: Platform.OS !== 'web' });
  const weather = useGetLocalWeather({ mutation: { retry: false, gcTime: 0 } });
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const refresh = async () => {
    if (busy.current) return;
    busy.current = true;
    setLocating(true);
    setMessage(null);
    setBlocked(false);
    weather.reset();
    try {
      let latitude: number;
      let longitude: number;
      if (Platform.OS === 'web') {
        if (typeof navigator === 'undefined' || !navigator.geolocation) throw new Error('Browser ini tidak mendukung lokasi. Buka Ohiya! di browser lain atau perangkat.');
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, (error) => {
            reject(new Error(error.code === 1
              ? 'Izin lokasi diblokir. Izinkan lokasi pada pengaturan situs. Jika web preview membatasinya, buka aplikasi di tab browser baru.'
              : error.code === 3
                ? 'Pencarian lokasi terlalu lama. Aktifkan GPS lalu coba lagi.'
                : 'Lokasi tidak tersedia. Aktifkan GPS atau layanan lokasi lalu coba lagi.'));
          }, { enableHighAccuracy: false, maximumAge: 300_000, timeout: 15_000 });
        });
        latitude = position.coords.latitude;
        longitude = position.coords.longitude;
      } else {
        const p = permission?.granted ? permission : await requestPermission();
        if (!p.granted) {
          setBlocked(!p.canAskAgain);
          throw new Error(p.canAskAgain
            ? 'Izin lokasi belum diberikan. Tekan coba lagi untuk mengizinkan.'
            : 'Izin lokasi diblokir. Aktifkan izin lokasi Ohiya! melalui Pengaturan perangkat.');
        }
        if (!(await Location.hasServicesEnabledAsync())) throw new Error('GPS mati. Aktifkan layanan lokasi lalu coba lagi.');
        // Expo's native lookup has no timeout option; race it to avoid an
        // indefinitely spinning control when a device cannot obtain a fix.
        let timer: ReturnType<typeof setTimeout> | undefined;
        const position = await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
          new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Pencarian lokasi terlalu lama. Periksa GPS lalu coba lagi.')), 15_000); }),
        ]).finally(() => { if (timer) clearTimeout(timer); });
        latitude = position.coords.latitude;
        longitude = position.coords.longitude;
      }
      if (!mounted.current) return;
      const approximate = roundApproximateWeatherLocation(latitude, longitude);
      if (!approximate) throw new Error('Lokasi tidak valid untuk cuaca.');
      let locationSaved = false;
      if (userId) {
        try {
          await AsyncStorage.setItem(weatherLocationKeyFor(userId), JSON.stringify(approximate));
          locationSaved = true;
        } catch {
          if (mounted.current) setMessage('Lokasi perkiraan tidak tersimpan untuk wawasan historis.');
        }
      }
      const result = await weather.mutateAsync({ data: approximate });
      if (mounted.current) {
        setAnalyticsCity(result.city ?? null);
        if (!locationSaved && userId) setMessage('Cuaca tersedia, tetapi lokasi perkiraan tidak tersimpan untuk wawasan historis.');
      }
    } catch (error) {
      if (mounted.current) setMessage(error instanceof Error && !('status' in error) ? error.message : 'Cuaca belum tersedia. Periksa koneksi lalu coba lagi.');
    } finally {
      busy.current = false;
      if (mounted.current) setLocating(false);
    }
  };
  const openSettings = async () => {
    if (Platform.OS === 'web') return;
    try { await Linking.openSettings(); }
    catch { setMessage('Pengaturan tidak dapat dibuka. Buka pengaturan izin lokasi perangkat secara manual.'); }
  };

  return { data: weather.data, loading: locating || weather.isPending, message, blocked, refresh, openSettings };
}
