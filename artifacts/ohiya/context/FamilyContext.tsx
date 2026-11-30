import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import {
  useFamilyAction, useGetFamilyDashboard, useRemoveFamilyPushDevices, useSetFamilyPushDevice,
  useSyncFamilyProgress, type FamilyActionInput, type FamilyDashboard,
} from '@workspace/api-client-react';
import { useAppIdentity } from '@/context/AppIdentityContext';
import { useHydration } from '@/context/HydrationContext';
import { dateKey, startOfDay, targetForDay } from '@/lib/hydration';
import { familyNotificationPermissionGranted, requestFamilyPushToken } from '@/lib/family-notifications';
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
  refetch: () => Promise<void>;
  act: (input: FamilyActionInput) => Promise<string | null>;
  busy: boolean;
  myDays: FDay[];
  sync: { state: SyncState; at: number | null; message: string | null };
  retrySync: () => void;
  pushEnabled: boolean;
  pushBusy: boolean;
  setPushEnabled: (enabled: boolean) => Promise<string | null>;
  disablePush: () => Promise<string | null>;
}

const Ctx = createContext<FamilyCtx | null>(null);
const DEMO_KEY = 'ohiya:demo:family:v2';
const OLD_DEMO_KEY = 'ohiya:demo:family:v1';
const pushOptInKey = (owner: string) => `ohiya:family-push:${owner}`;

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

function migrateDemoFamily(raw: string | null, now: number): DemoFamilyState {
  const fresh = createDemoFamily(now);
  if (!raw) return fresh;
  try {
    const old = JSON.parse(raw) as Partial<DemoFamilyState>;
    if (!old.dashboard || !Array.isArray(old.dashboard.connections)) return fresh;
    const removedPresets = new Set(['budi_ayah', 'nadia_adik']);
    const connections = old.dashboard.connections
      .filter((c) => c.id !== 'demo-c2' && c.id !== 'demo-c3')
      .map((c) => ({
        ...c,
        mySharingConsent: Boolean((c as { mySharingConsent?: boolean }).mySharingConsent ?? c.sharingEnabled),
        peerSharingConsent: Boolean((c as { peerSharingConsent?: boolean }).peerSharingConsent ?? c.sharingEnabled),
        sharingLastDrinkTime: c.username === 'rina_ibu' ? true : Boolean((c as { sharingLastDrinkTime?: boolean }).sharingLastDrinkTime),
        pushEnabled: c.username === 'rina_ibu' ? true : Boolean((c as { pushEnabled?: boolean }).pushEnabled),
        days: (c.id === 'demo-c1' && !c.days.some((d) => d.date === dateKey(now))
          ? fresh.dashboard.connections[0].days : c.days).map((day) => ({
          ...day,
          lastDrinkAt: day.lastDrinkAt ?? (day.date === dateKey(now) && day.totalMl > 0
            ? new Date(now - Math.min(32 * 60_000, now - startOfDay(now))).toISOString()
            : null),
        })),
      }));
    const reminders = (old.dashboard.reminders ?? [])
      .filter((r) => !removedPresets.has(r.username))
      .map((r) => ({ ...r, pushStatus: r.pushStatus ?? 'queued' as const }));
    const latest = fresh.dashboard.connections[0];
    const migratedConnections = connections.map((c) => ({
      ...latest,
      ...c,
      sharingLastDrinkTime: c.username === 'rina_ibu' && c.sharingEnabled ? true : c.sharingLastDrinkTime,
      pushEnabled: c.username === 'rina_ibu' && c.status === 'accepted' ? true : c.pushEnabled,
    }));
    const hasVisibleConnection = migratedConnections.some((c) =>
      c.status === 'accepted' && c.sharingEnabled && c.days.length > 0);
    const demoConnections = hasVisibleConnection
      ? migratedConnections
      : [latest, ...migratedConnections.filter((c) => c.username !== latest.username)];
    return {
      sentReminders: Object.fromEntries(Object.entries(old.sentReminders ?? {}).filter(([u]) => !removedPresets.has(u))),
      dashboard: {
        ...fresh.dashboard,
        ...old.dashboard,
        sharingEnabled: true,
        sharingLastDrinkTime: true,
        pushEnabled: false,
        connections: demoConnections,
        reminders,
      },
    };
  } catch {
    return fresh;
  }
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
  const setPushMutation = useSetFamilyPushDevice();
  const removePushMutation = useRemoveFamilyPushDevices();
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
      .then(async (raw) => {
        if (cancelled) return;
        const s = migrateDemoFamily(raw ?? await AsyncStorage.getItem(OLD_DEMO_KEY), Date.now());
        await AsyncStorage.setItem(DEMO_KEY, JSON.stringify(s));
        if (cancelled) return;
        demoRef.current = s;
        setDemo(s);
      })
      .catch(() => { if (!cancelled) { const s = createDemoFamily(); demoRef.current = s; setDemo(s); } });
    return () => { cancelled = true; };
  }, [isDemo, userId, today]);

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
    const includeLastDrinkTime = dash?.sharingLastDrinkTime === true &&
      dash.connections.some((c) => c.status === 'accepted' && c.sharingEnabled && c.sharingLastDrinkTime);
    const sig = snapshotSignature(token, includeLastDrinkTime
      ? myDays
      : myDays.map((d) => ({ ...d, lastDrinkAt: null })));
    const owner = userId;
    if (lastSig.current === sig || inflight.current === owner) return;
    inflight.current = owner;
    setSync((s) => ({ state: 'syncing', at: s.at, message: null }));
    const current = () => ownerRef.current === owner;
    syncAsync({ data: {
      consentToken: token,
      revision,
      days: myDays.map((d) => ({
        ...d,
        lastDrinkAt: includeLastDrinkTime ? d.lastDrinkAt : null,
      })),
    } })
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
  }, [canPublish, token, revision, myDays, syncNonce, userId, syncAsync, queryClient, dash?.sharingLastDrinkTime, dash?.connections]);

  const setPushEnabled = useCallback(async (enabled: boolean): Promise<string | null> => {
    if (isDemo) return enabled ? 'Mode demo menyimulasikan nudge dan tidak mengirim push.' : null;
    if (!userId) return 'Masuk dahulu untuk mengatur notifikasi.';
    const owner = userId;
    if (enabled) {
      try {
        const expoPushToken = await requestFamilyPushToken();
        if (ownerRef.current !== owner) return 'Akun berubah. Silakan aktifkan kembali pada akun yang benar.';
        await setPushMutation.mutateAsync({ data: { enabled: true, expoPushToken } });
        await AsyncStorage.setItem(pushOptInKey(owner), 'true');
      } catch (error) {
        return error instanceof Error ? error.message : apiMessage(error, 'Push belum dapat diaktifkan.');
      }
    } else {
      try {
        await removePushMutation.mutateAsync();
        await AsyncStorage.removeItem(pushOptInKey(owner));
      } catch (error) {
        return apiMessage(error, 'Push belum dapat dimatikan. Periksa koneksi lalu coba lagi.');
      }
    }
    await queryClient.invalidateQueries({ queryKey: ['family', userId] });
    return null;
  }, [isDemo, setPushMutation.mutateAsync, removePushMutation.mutateAsync, queryClient, userId]);

  useEffect(() => {
    if (isDemo || !userId || !dash?.pushEnabled || Platform.OS === 'web') return;
    const owner = userId;
    let cancelled = false;
    const reconcile = async (refresh: boolean) => {
      try {
        if (await AsyncStorage.getItem(pushOptInKey(owner)) !== 'true' || cancelled || ownerRef.current !== owner) return;
        if (!await familyNotificationPermissionGranted()) {
          if (cancelled || ownerRef.current !== owner) return;
          await removePushMutation.mutateAsync();
          await AsyncStorage.removeItem(pushOptInKey(owner));
        } else if (refresh) {
          // Refresh an existing opt-in only. Never prompt automatically.
          const token = await requestFamilyPushToken(false);
          if (cancelled || ownerRef.current !== owner) return;
          await setPushMutation.mutateAsync({ data: { enabled: true, expoPushToken: token } });
        }
        if (!cancelled) void queryClient.invalidateQueries({ queryKey: ['family', owner] });
      } catch {
        // No success is claimed on failed revocation/refresh; the explicit control remains available.
        if (!cancelled) void queryClient.invalidateQueries({ queryKey: ['family', owner] });
      }
    };
    void reconcile(false);
    const appState = AppState.addEventListener('change', (state) => { if (state === 'active') void reconcile(false); });
    const tokenChange = Notifications.addPushTokenListener(() => { void reconcile(true); });
    return () => { cancelled = true; appState.remove(); tokenChange.remove(); };
  }, [isDemo, userId, dash?.pushEnabled, queryClient, removePushMutation.mutateAsync, setPushMutation.mutateAsync]);

  const disablePush = useCallback(async (): Promise<string | null> => {
    if (isDemo || !userId) return null;
    try {
      await removePushMutation.mutateAsync();
      await queryClient.invalidateQueries({ queryKey: ['family', userId] });
      return null;
    } catch (error) {
      return apiMessage(error, 'Notifikasi push belum dapat dicabut. Pastikan perangkat terhubung sebelum keluar.');
    }
  }, [isDemo, userId, removePushMutation.mutateAsync, queryClient]);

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
      if (input.action === 'accept' || input.action === 'set_connection_consent' || input.action === 'disconnect') {
        lastSig.current = null;
        revokedToken.current = null;
      }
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
    refetch: async () => { if (!isDemo) await query.refetch(); },
    act,
    busy: action.isPending,
    myDays,
    sync: isDemo ? { state: 'ok', at: null, message: 'Simulasi lokal, tidak dikirim ke server.' } : sync,
    retrySync: () => { revokedToken.current = null; conflicts.current = 0; setSyncNonce((n) => n + 1); },
    pushEnabled: isDemo ? false : dash?.pushEnabled === true,
    pushBusy: setPushMutation.isPending || removePushMutation.isPending,
    setPushEnabled,
    disablePush,
  }), [isDemo, demo, dash, query, act, action.isPending, myDays, sync, setPushMutation.isPending, removePushMutation.isPending, setPushEnabled, disablePush]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFamily() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useFamily must be used inside FamilyProvider');
  return c;
}
