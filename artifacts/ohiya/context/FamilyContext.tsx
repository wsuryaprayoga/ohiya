import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import {
  useFamilyAction, useGetFamilyDashboard, useSyncFamilyProgress, type FamilyActionInput, type FamilyDashboard,
} from '@workspace/api-client-react';
import { useAppIdentity } from '@/context/AppIdentityContext';
import { useHydration } from '@/context/HydrationContext';
import { dateKey, targetForDay } from '@/lib/hydration';
import {
  buildFamilyDays, createDemoFamily, DemoFamilyState, demoFamilyReduce, FDay, snapshotSignature,
} from '@/lib/family';

export type SyncState = 'off' | 'waiting' | 'syncing' | 'ok' | 'error' | 'revoked';

interface FamilyCtx {
  isDemo: boolean;
  dashboard: FamilyDashboard | undefined;
  isLoading: boolean;
  error: string | null;
  /** Fetch failed but older data is shown: never present it as current. */
  isStale: boolean;
  updatedAt: number | null;
  refetch: () => void;
  act: (input: FamilyActionInput) => Promise<string | null>;
  busy: boolean;
  myDays: FDay[];
  sync: { state: SyncState; at: number | null; message: string | null };
  retrySync: () => void;
}

const Ctx = createContext<FamilyCtx | null>(null);
const DEMO_KEY = 'ohiya:demo:family:v1';

function statusOf(e: unknown): number | null {
  return e && typeof e === 'object' && 'status' in e && typeof (e as { status: unknown }).status === 'number' ? (e as { status: number }).status : null;
}
export function apiMessage(e: unknown, fallback: string): string {
  if (e && typeof e === 'object' && 'data' in e) {
    const data = (e as { data: unknown }).data;
    if (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string') return (data as { error: string }).error;
  }
  if (statusOf(e) === 429) return 'Terlalu sering. Tunggu sebentar lalu coba lagi.';
  return fallback;
}

export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const { userId, isSignedIn, isDemo } = useAppIdentity();
  const { entries, settings, stepTargets, status, userId: hydrationUser } = useHydration();
  const queryClient = useQueryClient();
  const [today, setToday] = useState(() => dateKey(Date.now()));
  const [demo, setDemo] = useState<DemoFamilyState | null>(null);
  const demoRef = useRef<DemoFamilyState | null>(null);
  const [sync, setSync] = useState<FamilyCtx['sync']>({ state: 'off', at: null, message: null });
  const [syncNonce, setSyncNonce] = useState(0);
  const lastSig = useRef<string | null>(null);
  const revokedToken = useRef<string | null>(null);
  /** Owner of the in-flight sync; a different (new) owner is never blocked by it. */
  const inflight = useRef<string | null>(null);
  const ownerRef = useRef<string | null>(userId);
  ownerRef.current = userId;
  const demoQueue = useRef<Promise<unknown>>(Promise.resolve());
  const conflicts = useRef(0);

  const queryKey = useMemo(() => ['family', userId, 'dashboard'] as const, [userId]);
  const enabled = Boolean(!isDemo && isSignedIn && userId);
  const query = useGetFamilyDashboard({
    query: { queryKey, enabled, refetchInterval: 30_000, staleTime: 10_000, retry: 1 },
  });
  const action = useFamilyAction();
  const syncMutation = useSyncFamilyProgress();
  const syncAsync = syncMutation.mutateAsync;

  useEffect(() => {
    const tick = setInterval(() => setToday(dateKey(Date.now())), 60_000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setToday(dateKey(Date.now()));
      if (!isDemo) void queryClient.invalidateQueries({ queryKey: ['family', userId] });
    });
    return () => { clearInterval(tick); sub.remove(); };
  }, [isDemo, queryClient, userId]);

  // Account switch: forget everything about the previous account.
  useEffect(() => {
    lastSig.current = null;
    revokedToken.current = null;
    conflicts.current = 0;
    inflight.current = null;
    setSync({ state: 'off', at: null, message: null });
    return () => { queryClient.removeQueries({ queryKey: ['family', userId] }); };
  }, [queryClient, userId]);

  // Demo: local example family only, never the server.
  useEffect(() => {
    if (!isDemo || !userId) { setDemo(null); demoRef.current = null; return; }
    let cancelled = false;
    AsyncStorage.getItem(DEMO_KEY)
      .then((raw) => {
        if (cancelled) return;
        let s: DemoFamilyState = createDemoFamily();
        if (raw) {
          try { s = JSON.parse(raw) as DemoFamilyState; } catch { /* reset */ }
        }
        demoRef.current = s;
        setDemo(s);
      })
      .catch(() => { if (!cancelled) { const s = createDemoFamily(); demoRef.current = s; setDemo(s); } });
    return () => { cancelled = true; };
  }, [isDemo, userId]);

  const myDays = useMemo(
    () => buildFamilyDays(entries, (t) => targetForDay({ settings, stepTargets }, t), Date.now()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries, settings.dailyTargetMl, stepTargets, today],
  );

  const dash = query.data;
  const token = dash?.consentToken ?? null;
  const hasAccepted = Boolean(dash?.connections.some((c) => c.status === 'accepted'));
  const canPublish = Boolean(!isDemo && userId && status === 'ready' && hydrationUser === userId && dash && dash.sharingEnabled && token && hasAccepted);
  const revision = dash?.revision ?? 0;

  // Aggregate sync: only after local data is ready, consent is on and a connection is accepted.
  useEffect(() => {
    if (!canPublish || !token) {
      setSync((s) => (s.state === 'off' ? s : { state: 'off', at: s.at, message: null }));
      return;
    }
    if (revokedToken.current === token) return;
    const sig = snapshotSignature(token, myDays);
    const owner = userId;
    if (lastSig.current === sig || inflight.current === owner) return;
    inflight.current = owner;
    setSync((s) => ({ state: 'syncing', at: s.at, message: null }));
    const current = () => ownerRef.current === owner;
    syncAsync({ data: { consentToken: token, revision, days: myDays } })
      .then(() => {
        if (!current()) return;
        lastSig.current = sig;
        conflicts.current = 0;
        setSync({ state: 'ok', at: Date.now(), message: null });
        void queryClient.invalidateQueries({ queryKey: ['family', owner] });
        // Local changes made while this request was in flight get re-evaluated now.
        setSyncNonce((n) => n + 1);
      })
      .catch((e: unknown) => {
        if (!current()) return;
        const code = statusOf(e);
        if (code === 409 && conflicts.current < 3) {
          conflicts.current += 1;
          setSync((s) => ({ state: 'waiting', at: s.at, message: 'Menyelaraskan versi data...' }));
          void query.refetch();
        } else if (code === 403) {
          revokedToken.current = token;
          setSync((s) => ({ state: 'revoked', at: s.at, message: 'Izin berbagi berubah. Ringkasan tidak dikirim.' }));
          void query.refetch();
        } else {
          setSync((s) => ({ state: 'error', at: s.at, message: apiMessage(e, 'Ringkasan belum tersinkron. Periksa koneksi.') }));
        }
      })
      .finally(() => { if (inflight.current === owner) inflight.current = null; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canPublish, token, revision, myDays, syncNonce, userId, syncAsync, queryClient]);

  const act = useCallback(async (input: FamilyActionInput): Promise<string | null> => {
    if (isDemo) {
      // Serialized so double taps never drop or overwrite each other; state only changes once saved.
      const step = async (): Promise<string | null> => {
        const cur = demoRef.current;
        if (!cur) return 'Data contoh belum siap.';
        const res = demoFamilyReduce(cur, input);
        if (res.error) return res.error;
        try {
          await AsyncStorage.setItem(DEMO_KEY, JSON.stringify(res.state));
        } catch {
          return 'Gagal menyimpan data contoh di perangkat. Coba lagi.';
        }
        demoRef.current = res.state;
        setDemo(res.state);
        return null;
      };
      const p = demoQueue.current.then(step, step);
      demoQueue.current = p;
      return p;
    }
    try {
      const next = await action.mutateAsync({ data: input });
      queryClient.setQueryData(queryKey, next);
      if (input.action === 'set_sharing') { lastSig.current = null; revokedToken.current = null; }
      return null;
    } catch (e) {
      return apiMessage(e, 'Belum bisa terhubung ke server. Coba lagi.');
    }
  }, [isDemo, action.mutateAsync, queryClient, queryKey]);

  const value = useMemo<FamilyCtx>(() => ({
    isDemo,
    dashboard: isDemo ? (demo?.dashboard as FamilyDashboard | undefined) : dash,
    isLoading: isDemo ? !demo : query.isLoading,
    error: !isDemo && query.isError && !dash ? apiMessage(query.error, 'Belum bisa memuat Keluarga. Periksa koneksi.') : null,
    isStale: !isDemo && query.isError && Boolean(dash),
    updatedAt: isDemo ? Date.now() : query.dataUpdatedAt || null,
    refetch: () => { if (!isDemo) void query.refetch(); },
    act,
    busy: action.isPending,
    myDays,
    sync: isDemo ? { state: 'ok', at: null, message: 'Simulasi lokal, tidak dikirim ke server.' } : sync,
    retrySync: () => { revokedToken.current = null; conflicts.current = 0; setSyncNonce((n) => n + 1); },
  }), [isDemo, demo, dash, query, act, action.isPending, myDays, sync]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFamily() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useFamily must be used inside FamilyProvider');
  return c;
}
