import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Pedometer } from 'expo-sensors';
import { useAppIdentity } from '@/context/AppIdentityContext';
import { dateKey, startOfDay } from '@/lib/hydration';
import {
  applyWatchReading, DailyStepRecord, mergeBackgroundStepCount, rollDay, sanitizeStepHistory,
  sanitizeStepState, startSession, StepState, upsertStepDay,
} from '@/lib/activity';
import { getBackgroundStepsState, startBackgroundSteps, stopBackgroundSteps } from '@/modules/steps-background';
import { restoredBestSteps } from '@/lib/achievements';

export type StepStatus = 'checking' | 'unsupported' | 'undetermined' | 'denied' | 'blocked' | 'active' | 'error';

interface StepsCtx {
  status: StepStatus;
  steps: number | null;
  /** Genuine local per-day sensor totals; dates without measurements are absent. */
  stepHistory: DailyStepRecord[];
  bestDailySteps: number;
  day: string;
  /** True when Android background tracking is not enabled. */
  foregroundOnly: boolean;
  backgroundEnabled: boolean;
  backgroundBusy: boolean;
  backgroundError: string | null;
  notificationPermissionBlocked: boolean;
  enable: () => Promise<void>;
  enableBackground: () => Promise<boolean>;
  disableBackground: () => Promise<boolean>;
  retry: () => void;
  openSettings: () => void;
}

const Ctx = createContext<StepsCtx | null>(null);
const keyFor = (uid: string) => `ohiya:v1:steps:${uid}`;

export function StepsProvider({ children }: { children: React.ReactNode }) {
  const { userId } = useAppIdentity();
  const [status, setStatus] = useState<StepStatus>('checking');
  const [state, setState] = useState<StepState>(() => ({ date: dateKey(Date.now()), steps: 0, lastSeen: null }));
  const [stepHistory, setStepHistory] = useState<DailyStepRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [bestDailySteps, setBestDailySteps] = useState(0);
  const bestStepsRef = useRef(0);
  const [nonce, setNonce] = useState(0);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [backgroundEnabled, setBackgroundEnabled] = useState(false);
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const [backgroundError, setBackgroundError] = useState<string | null>(null);
  const [notificationPermissionBlocked, setNotificationPermissionBlocked] = useState(false);
  const [backgroundReady, setBackgroundReady] = useState(Platform.OS !== 'android');
  const stateRef = useRef(state);
  stateRef.current = state;
  const stepHistoryRef = useRef<DailyStepRecord[]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isIOS = Platform.OS === 'ios';

  const persist = useCallback((next: StepState, history: DailyStepRecord[]) => {
    if (!userId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void AsyncStorage.setItem(keyFor(userId), JSON.stringify({ date: next.date, steps: next.steps, bestDailySteps: bestStepsRef.current, history })).catch(() => {});
    }, 800);
  }, [userId]);

  const update = useCallback((fn: (s: StepState) => StepState, recordHistory = true) => {
    const next = fn(stateRef.current);
    const best = Math.max(bestStepsRef.current, stateRef.current.steps, next.steps);
    bestStepsRef.current = best;
    setBestDailySteps(best);
    stateRef.current = next;
    setState(next);
    let history = stepHistoryRef.current;
    if (recordHistory) {
      history = upsertStepDay(history, next.date, next.steps, dateKey(Date.now()));
      stepHistoryRef.current = history;
      setStepHistory(history);
    }
    persist(next, history);
  }, [persist]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);

  // Load the persisted count for this account (Android foreground total so far today).
  useEffect(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    bestStepsRef.current = 0;
    setBestDailySteps(0);
    setLoaded(false);
    setBackgroundEnabled(false);
    setBackgroundError(null);
    setNotificationPermissionBlocked(false);
    setBackgroundReady(Platform.OS !== 'android');
    const today = dateKey(Date.now());
    const fresh = { date: today, steps: 0, lastSeen: null };
    stateRef.current = fresh;
    setState(fresh);
    stepHistoryRef.current = [];
    setStepHistory([]);
    if (!userId) return;
    let cancelled = false;
    AsyncStorage.getItem(keyFor(userId))
      .then(async (raw) => {
        if (cancelled) return;
        const parsed = raw ? JSON.parse(raw) : null;
        const s = sanitizeStepState(parsed, today);
        let history = sanitizeStepHistory(parsed?.history, today);
        if (parsed && typeof parsed === 'object') {
          const previous = parsed as { date?: unknown; steps?: unknown };
          if (typeof previous.date === 'string' && typeof previous.steps === 'number' && previous.steps > 0) {
            history = upsertStepDay(history, previous.date, previous.steps, today);
          }
        }
        const best = restoredBestSteps(parsed);
        bestStepsRef.current = best;
        setBestDailySteps(best);
        stepHistoryRef.current = history;
        setStepHistory(history);
        stateRef.current = s;
        setState(s);
        const normalized = JSON.stringify({ date: s.date, steps: s.steps, bestDailySteps: best, history });
        if (raw && raw !== normalized) await AsyncStorage.setItem(keyFor(userId), normalized);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [userId]);

  // Availability + permission check (never requests on its own).
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setStatus('checking');
    (async () => {
      if (Platform.OS === 'web') { setStatus('unsupported'); return; }
      try {
        const available = await Pedometer.isAvailableAsync();
        if (cancelled) return;
        if (!available) { setStatus('unsupported'); return; }
        const perm = await Pedometer.getPermissionsAsync();
        if (cancelled) return;
        setStatus(perm.granted ? 'active' : perm.status === 'undetermined' ? 'undetermined' : perm.canAskAgain ? 'denied' : 'blocked');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, [userId, nonce, active]);

  // Restore a previously enabled Android service only after identity, sensor permission,
  // and notification permission are confirmed in the foreground.
  useEffect(() => {
    if (Platform.OS !== 'android') {
      setBackgroundReady(true);
      return;
    }
    if (!userId) {
      setBackgroundEnabled(false);
      setBackgroundReady(true);
      return;
    }
    if (!loaded || status === 'checking') {
      setBackgroundReady(false);
      return;
    }
    if (status !== 'active') {
      if (status === 'blocked' || status === 'denied' || status === 'unsupported') {
        try {
          if (getBackgroundStepsState(userId)?.enabled) {
            void stopBackgroundSteps(userId, dateKey(Date.now()), stateRef.current.steps).catch(() => {});
          }
        } catch {
          // Expo Go does not include the app's custom Android service.
        }
      }
      setBackgroundEnabled(false);
      setBackgroundReady(true);
      return;
    }
    if (!active) return;

    let cancelled = false;
    setBackgroundReady(false);
    void (async () => {
      try {
        const stored = getBackgroundStepsState(userId);
        if (!stored?.enabled) {
          const notificationPermission = await Notifications.getPermissionsAsync();
          if (!cancelled) {
            setBackgroundEnabled(false);
            setNotificationPermissionBlocked(!notificationPermission.granted && !notificationPermission.canAskAgain);
            if (notificationPermission.granted) setBackgroundError(null);
          }
          return;
        }
        const notificationPermission = await Notifications.getPermissionsAsync();
        if (!notificationPermission.granted) {
          await stopBackgroundSteps(userId, dateKey(Date.now()), stateRef.current.steps);
          if (!cancelled) {
            setBackgroundEnabled(false);
            setNotificationPermissionBlocked(!notificationPermission.canAskAgain);
            setBackgroundError('Izinkan notifikasi Ohiya di Pengaturan untuk melanjutkan hitung langkah di background.');
          }
          return;
        }
        if (!stored.running) {
          await startBackgroundSteps(
            userId,
            stateRef.current.date === dateKey(Date.now()) ? stateRef.current.steps : 0,
          );
        }
        const latest = getBackgroundStepsState(userId);
        if (cancelled) return;
        setBackgroundEnabled(latest?.enabled ?? true);
        setBackgroundError(null);
        setNotificationPermissionBlocked(false);
        if (latest && latest.day === dateKey(Date.now())) {
          update((current) => mergeBackgroundStepCount(current, dateKey(Date.now()), latest.day, latest.steps));
        }
      } catch {
        if (!cancelled) {
          setBackgroundEnabled(false);
          setBackgroundError('Layanan langkah belum dapat dijalankan. Coba aktifkan lagi.');
        }
      } finally {
        if (!cancelled) setBackgroundReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [active, loaded, status, userId, update]);

  // Account changes stop the previous user's service; step data remains local per account.
  const previousUserId = useRef(userId);
  useEffect(() => {
    const previous = previousUserId.current;
    if (Platform.OS === 'android' && previous && previous !== userId) {
      void stopBackgroundSteps(previous, dateKey(Date.now()), 0).catch(() => {});
    }
    previousUserId.current = userId;
  }, [userId]);

  // Android uses the foreground service when enabled and the JS sensor otherwise.
  useEffect(() => {
    if (status !== 'active' || !loaded || !active || !userId || !backgroundReady) return;
    if (Platform.OS === 'android' && backgroundEnabled) {
      const syncFromService = () => {
        const latest = getBackgroundStepsState(userId);
        if (!latest || latest.day !== dateKey(Date.now())) return;
        const today = dateKey(Date.now());
        const current = stateRef.current;
        const merged = mergeBackgroundStepCount(current, today, latest.day, latest.steps);
        if (current.steps !== merged.steps || current.date !== merged.date || current.lastSeen !== merged.lastSeen) {
          update(() => merged);
        }
      };
      syncFromService();
      const poll = setInterval(syncFromService, 5000);
      return () => clearInterval(poll);
    }
    let cancelled = false;
    const today = () => dateKey(Date.now());
    const queryIOS = async () => {
      try {
        const res = await Pedometer.getStepCountAsync(new Date(startOfDay(Date.now())), new Date());
        if (!cancelled) update(() => ({ date: today(), steps: Math.max(0, Math.round(res.steps)), lastSeen: null }));
      } catch {
        if (!cancelled) setStatus('error');
      }
    };
    if (isIOS) void queryIOS();
    else update((s) => startSession(s, today()), false);
    let lastQuery = 0;
    const sub = Pedometer.watchStepCount((r) => {
      if (isIOS) {
        if (Date.now() - lastQuery > 5000) { lastQuery = Date.now(); void queryIOS(); }
      } else {
        update((s) => applyWatchReading(s, today(), r.steps));
      }
    });
    const tick = setInterval(() => {
      if (isIOS) void queryIOS();
      else if (stateRef.current.date !== today()) update((s) => rollDay(s, today()), false);
    }, 60_000);
    return () => {
      cancelled = true;
      sub.remove();
      clearInterval(tick);
    };
  }, [status, loaded, active, userId, isIOS, update, backgroundReady, backgroundEnabled]);

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  const enable = useCallback(async () => {
    try {
      const perm = await Pedometer.requestPermissionsAsync();
      setStatus(perm.granted ? 'active' : perm.canAskAgain ? 'denied' : 'blocked');
    } catch {
      setStatus('error');
    }
  }, []);

  const enableBackground = useCallback(async () => {
    if (Platform.OS !== 'android' || !userId) {
      setBackgroundError('Penghitungan background tersedia untuk akun Android yang sudah masuk.');
      return false;
    }
    setBackgroundBusy(true);
    setBackgroundError(null);
    setBackgroundReady(false);
    try {
      const available = await Pedometer.isAvailableAsync();
      if (!available) {
        setStatus('unsupported');
        setBackgroundError('Sensor langkah tidak tersedia di perangkat ini.');
        return false;
      }
      let sensorPermission = await Pedometer.getPermissionsAsync();
      if (!sensorPermission.granted && sensorPermission.canAskAgain) {
        sensorPermission = await Pedometer.requestPermissionsAsync();
      }
      if (!sensorPermission.granted) {
        setStatus(sensorPermission.canAskAgain ? 'denied' : 'blocked');
        setBackgroundError('Izinkan akses aktivitas agar Ohiya dapat menghitung langkah.');
        return false;
      }
      let notificationPermission = await Notifications.getPermissionsAsync();
      if (!notificationPermission.granted && notificationPermission.canAskAgain) {
        notificationPermission = await Notifications.requestPermissionsAsync();
      }
      if (!notificationPermission.granted) {
        setNotificationPermissionBlocked(!notificationPermission.canAskAgain);
        setBackgroundError('Izinkan notifikasi Ohiya agar layanan hitung langkah dapat berjalan.');
        return false;
      }

      const today = dateKey(Date.now());
      const initialSteps = stateRef.current.date === today ? stateRef.current.steps : 0;
      await startBackgroundSteps(userId, initialSteps);
      setStatus('active');
      setBackgroundEnabled(true);
      setBackgroundError(null);
      setNotificationPermissionBlocked(false);
      const latest = getBackgroundStepsState(userId);
      if (latest?.day === today) {
        update((current) => mergeBackgroundStepCount(current, today, latest.day, latest.steps));
      }
      return true;
    } catch {
      setBackgroundEnabled(false);
      setBackgroundError('Layanan langkah belum dapat dijalankan. Periksa izin dan coba lagi.');
      return false;
    } finally {
      setBackgroundReady(true);
      setBackgroundBusy(false);
    }
  }, [userId, update]);

  const disableBackground = useCallback(async () => {
    if (Platform.OS !== 'android' || !userId) return false;
    setBackgroundBusy(true);
    setBackgroundReady(false);
    setBackgroundError(null);
    try {
      const today = dateKey(Date.now());
      const currentSteps = stateRef.current.date === today ? stateRef.current.steps : 0;
      const latest = await stopBackgroundSteps(userId, today, currentSteps);
      setBackgroundEnabled(false);
      if (latest?.day === today) {
        update((current) => mergeBackgroundStepCount(current, today, latest.day, latest.steps));
      }
      return true;
    } catch {
      setBackgroundError('Layanan langkah belum dapat dimatikan. Coba lagi.');
      return false;
    } finally {
      setBackgroundReady(true);
      setBackgroundBusy(false);
    }
  }, [userId, update]);

  const value = useMemo<StepsCtx>(() => {
    const today = dateKey(Date.now());
    return {
      status,
      bestDailySteps: loaded ? bestDailySteps : 0,
      steps: status === 'active' && loaded ? (state.date === today ? state.steps : 0) : null,
      stepHistory: loaded ? stepHistory : [],
      day: today,
      foregroundOnly: Platform.OS === 'android' && !backgroundEnabled,
      backgroundEnabled,
      backgroundBusy,
      backgroundError,
      notificationPermissionBlocked,
      enable,
      enableBackground,
      disableBackground,
      retry: () => setNonce((n) => n + 1),
      openSettings: () => { void Linking.openSettings().catch(() => {}); },
    };
  }, [status, loaded, state, stepHistory, bestDailySteps, enable, enableBackground, disableBackground, backgroundEnabled, backgroundBusy, backgroundError, notificationPermissionBlocked]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSteps() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useSteps must be used inside StepsProvider');
  return c;
}
