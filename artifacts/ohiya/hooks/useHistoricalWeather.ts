import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useGetHistoricalWeather, type DailyHistoricalWeather } from '@workspace/api-client-react';
import { useAppIdentity } from '@/context/AppIdentityContext';
import { parseSavedWeatherLocation, weatherLocationKeyFor } from '@/lib/weather-history';

export function useHistoricalWeather(startDate: string | null, endDate: string | null) {
  const { userId } = useAppIdentity();
  const mutation = useGetHistoricalWeather({ mutation: { retry: false, gcTime: 0 } });
  const [location, setLocation] = useState<ReturnType<typeof parseSavedWeatherLocation>>(null);
  const [locationReady, setLocationReady] = useState(false);
  const [days, setDays] = useState<DailyHistoricalWeather[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const requestVersion = useRef(0);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    setLocation(null);
    setLocationReady(false);
    if (!userId) {
      setLocationReady(true);
      return () => { cancelled = true; };
    }
    AsyncStorage.getItem(weatherLocationKeyFor(userId))
      .then((raw) => {
        if (cancelled) return;
        setLocation(parseSavedWeatherLocation(raw));
      })
      .catch(() => {
        if (!cancelled) setLocation(null);
      })
      .finally(() => {
        if (!cancelled) setLocationReady(true);
      });
    return () => {
      cancelled = true;
      requestVersion.current++;
    };
  }, [userId]));

  useEffect(() => {
    if (!locationReady || !location || !startDate || !endDate) {
      setDays([]);
      setLoading(false);
      setFailed(false);
      return;
    }
    const version = ++requestVersion.current;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    mutation.mutateAsync({ data: { ...location, startDate, endDate } })
      .then((response) => {
        if (!cancelled && requestVersion.current === version) setDays(response.days);
      })
      .catch(() => {
        if (!cancelled && requestVersion.current === version) {
          setDays([]);
          setFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled && requestVersion.current === version) setLoading(false);
      });
    return () => {
      cancelled = true;
      requestVersion.current++;
    };
  }, [locationReady, location, startDate, endDate, mutation.mutateAsync]);

  return { days, loading, failed, hasSavedLocation: Boolean(location), locationReady };
}
