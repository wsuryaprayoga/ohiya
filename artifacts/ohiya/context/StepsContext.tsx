import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pedometer } from 'expo-sensors';
import { useAppIdentity } from '@/context/AppIdentityContext';
import { dateKey, startOfDay } from '@/lib/hydration';
import { applyWatchReading, rollDay, sanitizeStepState, startSession, StepState } from '@/lib/activity';

export type StepStatus = 'checking' | 'unsupported' | 'undetermined' | 'denied' | 'blocked' | 'active' | 'error';

interface StepsCtx {
  status: StepStatus;
  steps: number | null;
  day: string;
  /** Android only counts while Ohiya is open; iOS reads today's total from the motion sensor. */
  foregroundOnly: boolean;
  enable: () => Promise<void>;
  retry: () => void;
  openSettings: () => void;
}

const Ctx = createContext<StepsCtx | null>(null);
const keyFor = (uid: string) => `ohiya:v1:steps:${uid}`;

export function StepsProvider({ children }: { children: React.ReactNode }) {
  const { userId } = useAppIdentity();
  const [status, setStatus] = useState<StepStatus>('checking');
  const [state, setState] = useState<StepState>(() => ({ date: dateKey(Date.now()), steps: 0, lastSeen: null }));
  const [loaded, setLoaded] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const stateRef = useRef(state);
  stateRef.current = state;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isIOS = Platform.OS === 'ios';

  const persist = useCallback((next: StepState) => {
    if (!userId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void AsyncStorage.setItem(keyFor(userId), JSON.stringify({ date: next.date, steps: next.steps })).catch(() => {});
    }, 800);
  }, [userId]);

  const update = useCallback((fn: (s: StepState) => StepState) => {
    const next = fn(stateRef.current);
    stateRef.current = next;
    setState(next);
    persist(next);
  }, [persist]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);

  // Load the persisted count for this account (Android foreground total so far today).
  useEffect(() => {
    setLoaded(false);
    const today = dateKey(Date.now());
    const fresh = { date: today, steps: 0, lastSeen: null };
    stateRef.current = fresh;
    setState(fresh);
    if (!userId) return;
    let cancelled = false;
    AsyncStorage.getItem(keyFor(userId))
      .then((raw) => {
        if (cancelled) return;
        const s = sanitizeStepState(raw ? JSON.parse(raw) : null, today);
        stateRef.current = s;
        setState(s);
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

  // Live counting only while granted, loaded and in the foreground.
  useEffect(() => {
    if (status !== 'active' || !loaded || !active || !userId) return;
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
    else update((s) => startSession(s, today()));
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
      else if (stateRef.current.date !== today()) update((s) => rollDay(s, today()));
    }, 60_000);
    return () => {
      cancelled = true;
      sub.remove();
      clearInterval(tick);
    };
  }, [status, loaded, active, userId, isIOS, update]);

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  const enable = useCallback(async () => {
    try {
      const perm = await Pedometer.requestPermissionsAsync();
      setStatus(perm.granted ? 'active' : perm.canAskAgain ? 'denied' : 'blocked');
    } catch {
      setStatus('error');
    }
  }, []);

  const value = useMemo<StepsCtx>(() => {
    const today = dateKey(Date.now());
    return {
      status,
      steps: status === 'active' && loaded ? (state.date === today ? state.steps : 0) : null,
      day: today,
      foregroundOnly: Platform.OS === 'android',
      enable,
      retry: () => setNonce((n) => n + 1),
      openSettings: () => { void Linking.openSettings().catch(() => {}); },
    };
  }, [status, loaded, state, enable]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSteps() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useSteps must be used inside StepsProvider');
  return c;
}
