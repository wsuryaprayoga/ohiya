import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';
import { useAppIdentity } from '@/context/AppIdentityContext';
import {
  getGetAnalyticsConsentQueryKey,
  useGetAnalyticsConsent,
  useRecordAnalyticsEvents,
} from '@workspace/api-client-react';
import { ANALYTICS_NOTICE_VERSION } from '@workspace/api-zod';
import { analyticsDate, behaviorSummary } from '@/lib/analytics-summary';
import { applyAkgTargetSettings } from '@/lib/hydration-knowledge';
import {
  DrinkType, HydrationEntry, makeId, normalizeEntry, sanitizeData, Settings, StepTargetDecision, SugarLevel, targetForDay, UserData,
} from '@/lib/hydration';

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface Ctx {
  status: Status;
  error: string | null;
  userId: string | null;
  entries: HydrationEntry[];
  settings: Settings;
  stepTargets: Record<string, StepTargetDecision>;
  /** Date-aware daily target (base target plus accepted step bonus for that day). */
  targetFor: (t: number) => number;
  todayTarget: number;
  retry: () => void;
  refresh: () => Promise<void>;
  addEntry: (e: { drinkType: DrinkType; amountMl: number; timestamp?: number; sugar?: SugarLevel }) => Promise<boolean>;
  updateEntry: (id: string, patch: Partial<Omit<HydrationEntry, 'id'>>) => Promise<boolean>;
  deleteEntry: (id: string) => Promise<boolean>;
  updateSettings: (patch: Partial<Settings>) => Promise<boolean>;
  clearEntries: () => Promise<boolean>;
  setAnalyticsCity: (city: string | null) => void;
}

const HydrationContext = createContext<Ctx | null>(null);
const keyFor = (uid: string) => `ohiya:v1:user:${uid}`;
const EMPTY = sanitizeData(null);

function localDateKey(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function countBucket(count: number): 'zero' | 'one' | 'two_to_four' | 'five_or_more' {
  if (count <= 0) return 'zero';
  if (count === 1) return 'one';
  if (count <= 4) return 'two_to_four';
  return 'five_or_more';
}

function appPlatform(): 'ios' | 'android' | 'web' {
  if (Platform.OS === 'ios' || Platform.OS === 'android') return Platform.OS;
  return 'web';
}

export function HydrationProvider({ children }: { children: React.ReactNode }) {
  const { isLoaded, userId, isDemo } = useAppIdentity();
  const queryClient = useQueryClient();
  const [data, setData] = useState<UserData>(EMPTY);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [analyticsCity, setCity] = useState<{ owner: string; day: string; value: string } | null>(null);
  const [analyticsClock, setAnalyticsClock] = useState(Date.now);
  const setAnalyticsCity = useCallback((city: string | null) => {
    if (!userId || isDemo) return;
    setCity(city ? { owner: userId, day: analyticsDate(Date.now()), value: city } : null);
  }, [userId, isDemo]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setAnalyticsClock(Date.now());
    });
    // Only recomputes local daily buckets; identical snapshots never send requests.
    const timer = setInterval(() => setAnalyticsClock(Date.now()), 5 * 60 * 1000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, []);
  const dataRef = useRef<UserData>(EMPTY);
  const ownerRef = useRef<string | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const lastAnalyticsSnapshot = useRef<string | null>(null);
  const analyticsConsentKey = [...getGetAnalyticsConsentQueryKey(), userId ?? 'signed-out'];
  const analyticsConsent = useGetAnalyticsConsent({
    query: {
      enabled: Boolean(!isDemo && userId && isLoaded && status === 'ready' && loadedFor === userId),
      queryKey: analyticsConsentKey,
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  });
  const { mutate: recordAnalyticsEvents } = useRecordAnalyticsEvents({
    mutation: { retry: 2 },
  });

  useEffect(() => {
    if (isDemo || !isLoaded || !userId) return;
    void queryClient.invalidateQueries({ queryKey: getGetAnalyticsConsentQueryKey() });
  }, [isDemo, isLoaded, userId, queryClient]);

  useEffect(() => {
    const consent = analyticsConsent.data;
    if (isDemo || !consent?.enabled) {
      lastAnalyticsSnapshot.current = null;
      return;
    }
    if (
      !userId ||
      status !== 'ready' ||
      loadedFor !== userId ||
      !consent.enabledAt ||
      consent.noticeVersion !== ANALYTICS_NOTICE_VERSION ||
      (data.settings.age != null && data.settings.age < 18)
    ) return;

    const now = Date.now();
    const today = analyticsDate(now);
    const consentedAt = new Date(String(consent.enabledAt)).getTime();
    const city = analyticsCity?.owner === userId && analyticsCity.day === today ? analyticsCity.value : null;
    const behavior = behaviorSummary(data.entries, data.settings, targetForDay(data, now), consentedAt, now, city);
    const appVersion = Constants.expoConfig?.version ?? '1.0.0';
    const loggedCountBucket = countBucket(behavior.drinkCount);
    const goalReached = behavior.drinkCount > 0 && behavior.totalMl >= behavior.targetMl;
    const snapshot = JSON.stringify([
      userId,
      today,
      String(consent.enabledAt),
      loggedCountBucket,
      goalReached,
      appVersion,
      appPlatform(),
      behavior,
    ]);
    if (lastAnalyticsSnapshot.current === snapshot) return;
    lastAnalyticsSnapshot.current = snapshot;

    recordAnalyticsEvents({
      data: {
        events: [
          { eventType: 'app_opened', eventDate: today, platform: appPlatform(), appVersion },
          {
            eventType: 'daily_hydration_summary',
            eventDate: today,
            platform: appPlatform(),
            appVersion,
            loggedCountBucket,
            goalReached,
            behavior,
          },
        ],
      },
    }, {
      onError: () => {
        if (lastAnalyticsSnapshot.current === snapshot) lastAnalyticsSnapshot.current = null;
      },
    });
  }, [
    analyticsConsent.data,
    data.entries,
    data.settings,
    data.stepTargets,
    isDemo,
    loadedFor,
    recordAnalyticsEvents,
    status,
    userId,
    analyticsCity,
    analyticsClock,
  ]);

  useEffect(() => {
    // Account changed: drop everything from memory before loading the next user.
    ownerRef.current = null;
    dataRef.current = EMPTY;
    setData(EMPTY);
    setLoadedFor(null);
    setError(null);
    if (!isLoaded || !userId) {
      setStatus('idle');
      return;
    }
    let cancelled = false;
    setStatus('loading');
    AsyncStorage.getItem(keyFor(userId))
      .then(async (raw) => {
        if (cancelled) return;
        const parsed = sanitizeData(raw ? JSON.parse(raw) : null);
        const normalized = JSON.stringify(parsed);
        if (raw && raw !== normalized) await AsyncStorage.setItem(keyFor(userId), normalized);
        if (cancelled) return;
        dataRef.current = parsed;
        ownerRef.current = userId;
        setData(parsed);
        setLoadedFor(userId);
        setStatus('ready');
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setStatus('error');
        setError(e instanceof Error ? `Gagal membaca data lokal: ${e.message}` : 'Gagal membaca data lokal.');
      });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, userId, nonce]);

  const commit = useCallback(
    (mutate: (d: UserData) => UserData): Promise<boolean> => {
      const owner = ownerRef.current;
      if (!owner || owner !== userId || status !== 'ready') {
        setError('Data belum siap. Tunggu sebentar lalu coba lagi.');
        return Promise.resolve(false);
      }
      const run = async () => {
        if (ownerRef.current !== owner) return false;
        const prev = dataRef.current;
        const next = mutate(prev);
        try {
          await AsyncStorage.setItem(keyFor(owner), JSON.stringify(next));
          if (ownerRef.current !== owner) return false;
          dataRef.current = next;
          setData(next);
          setError(null);
          return true;
        } catch (e: unknown) {
          setError(e instanceof Error ? `Gagal menyimpan: ${e.message}` : 'Gagal menyimpan data.');
          return false;
        }
      };
      const p = queue.current.then(run, run);
      queue.current = p;
      return p;
    },
    [userId, status],
  );

  const refresh = useCallback(async () => {
    const owner = userId;
    if (!owner || ownerRef.current !== owner) return;
    await queue.current.catch(() => undefined);
    try {
      const raw = await AsyncStorage.getItem(keyFor(owner));
      if (ownerRef.current !== owner) return;
      const next = sanitizeData(raw ? JSON.parse(raw) : null);
      const normalized = JSON.stringify(next);
      if (raw && raw !== normalized) await AsyncStorage.setItem(keyFor(owner), normalized);
      if (ownerRef.current !== owner) return;
      dataRef.current = next;
      setData(next);
      setLoadedFor(owner);
      setStatus('ready');
      setError(null);
    } catch (e: unknown) {
      if (ownerRef.current !== owner) return;
      setError(e instanceof Error ? `Gagal membaca data lokal: ${e.message}` : 'Gagal membaca data lokal.');
    }
  }, [userId]);

  const value = useMemo<Ctx>(() => {
    const visible = loadedFor && loadedFor === userId ? data : EMPTY;
    return {
      status,
      error,
      userId: userId ?? null,
      entries: visible.entries,
      settings: visible.settings,
      stepTargets: visible.stepTargets,
      targetFor: (t: number) => targetForDay(visible, t),
      todayTarget: targetForDay(visible, Date.now()),
      retry: () => setNonce((n) => n + 1),
      refresh,
      addEntry: ({ drinkType, amountMl, timestamp, sugar }) =>
        commit((d) => ({ ...d, entries: [...d.entries, normalizeEntry({ id: makeId(), drinkType, amountMl, timestamp: timestamp ?? Date.now(), sugar })] })),
      // Patch with `sugar: undefined` to clear; switching to water always clears.
      updateEntry: (id, patch) => commit((d) => ({ ...d, entries: d.entries.map((e) => (e.id === id ? normalizeEntry({ ...e, ...patch }) : e)) })),
      deleteEntry: (id) => commit((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== id) })),
      updateSettings: (patch) => commit((d) => ({ ...d, settings: applyAkgTargetSettings(d.settings, patch) })),
      clearEntries: () => commit((d) => ({ ...d, entries: [] })),
      setAnalyticsCity,
    };
  }, [data, loadedFor, userId, status, error, commit, refresh, setAnalyticsCity]);

  return <HydrationContext.Provider value={value}>{children}</HydrationContext.Provider>;
}

export function useHydration() {
  const ctx = useContext(HydrationContext);
  if (!ctx) throw new Error('useHydration must be used inside HydrationProvider');
  return ctx;
}
