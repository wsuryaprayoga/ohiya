import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@clerk/expo';
import { DrinkType, HydrationEntry, makeId, sanitizeData, Settings, UserData } from '@/lib/hydration';

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface Ctx {
  status: Status;
  error: string | null;
  userId: string | null;
  entries: HydrationEntry[];
  settings: Settings;
  retry: () => void;
  addEntry: (e: { drinkType: DrinkType; amountMl: number; timestamp?: number }) => Promise<boolean>;
  updateEntry: (id: string, patch: Partial<Omit<HydrationEntry, 'id'>>) => Promise<boolean>;
  deleteEntry: (id: string) => Promise<boolean>;
  updateSettings: (patch: Partial<Settings>) => Promise<boolean>;
  clearEntries: () => Promise<boolean>;
}

const HydrationContext = createContext<Ctx | null>(null);
const keyFor = (uid: string) => `ohiya:v1:user:${uid}`;
const EMPTY = sanitizeData(null);

export function HydrationProvider({ children }: { children: React.ReactNode }) {
  const { isLoaded, userId } = useAuth();
  const [data, setData] = useState<UserData>(EMPTY);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const dataRef = useRef<UserData>(EMPTY);
  const ownerRef = useRef<string | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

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
      .then((raw) => {
        if (cancelled) return;
        const parsed = sanitizeData(raw ? JSON.parse(raw) : null);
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

  const value = useMemo<Ctx>(() => {
    const visible = loadedFor && loadedFor === userId ? data : EMPTY;
    return {
      status,
      error,
      userId: userId ?? null,
      entries: visible.entries,
      settings: visible.settings,
      retry: () => setNonce((n) => n + 1),
      addEntry: ({ drinkType, amountMl, timestamp }) =>
        commit((d) => ({ ...d, entries: [...d.entries, { id: makeId(), drinkType, amountMl, timestamp: timestamp ?? Date.now() }] })),
      updateEntry: (id, patch) => commit((d) => ({ ...d, entries: d.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),
      deleteEntry: (id) => commit((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== id) })),
      updateSettings: (patch) =>
        commit((d) => ({ ...d, settings: { ...d.settings, ...patch, reminder: { ...d.settings.reminder, ...(patch.reminder ?? {}) } } })),
      clearEntries: () => commit((d) => ({ ...d, entries: [] })),
    };
  }, [data, loadedFor, userId, status, error, commit]);

  return <HydrationContext.Provider value={value}>{children}</HydrationContext.Provider>;
}

export function useHydration() {
  const ctx = useContext(HydrationContext);
  if (!ctx) throw new Error('useHydration must be used inside HydrationProvider');
  return ctx;
}
