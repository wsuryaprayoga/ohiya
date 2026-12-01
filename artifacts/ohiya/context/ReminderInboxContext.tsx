import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppIdentity } from './AppIdentityContext';
import { useHydration } from './HydrationContext';
import { advanceInbox, InboxState, parseInbox, ScheduledMessage } from '@/lib/reminder-inbox';

const Ctx = createContext<{ messages: ScheduledMessage[]; error: string | null; markRead: () => Promise<boolean> } | null>(null);
export function ReminderInboxProvider({ children }: { children: React.ReactNode }) {
  const { userId } = useAppIdentity();
  return <AccountInbox key={userId ?? 'signed-out'} owner={userId}>{children}</AccountInbox>;
}
function AccountInbox({ children, owner }: { children: React.ReactNode; owner: string | null }) {
  const { settings, status } = useHydration();
  const [state, setState] = useState<InboxState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<InboxState | null>(null);
  const mounted = useRef(true);
  const queue = useRef(Promise.resolve());
  const key = `ohiya:v1:reminder-inbox:${owner}`;
  useEffect(() => {
    mounted.current = true;
    if (owner) {
      void AsyncStorage.getItem(key).then((raw) => {
        if (!mounted.current) return;
        current.current = parseInbox(raw);
        setState(current.current);
        setLoaded(true);
      }).catch(() => {
        if (mounted.current) setError('Riwayat pengingat gagal dimuat. Muat ulang aplikasi untuk mencoba lagi.');
      });
    }
    return () => { mounted.current = false; };
  }, [key, owner]);
  const commit = useCallback(async (change: (prev: InboxState | null) => InboxState) => {
    let ok = false;
    const job = queue.current.then(async () => {
      if (!mounted.current) return;
      const next = change(current.current);
      try {
        await AsyncStorage.setItem(key, JSON.stringify(next));
        if (!mounted.current) return;
        current.current = next;
        setState(next);
        setError(null);
        ok = true;
      } catch {
        if (mounted.current) setError('Riwayat pengingat gagal disimpan. Status baca belum diubah.');
      }
    });
    queue.current = job.catch(() => undefined);
    await job;
    return ok;
  }, [key]);
  useEffect(() => {
    if (!owner || !loaded || status !== 'ready') return;
    const tick = () => { void commit((prev) => advanceInbox(prev, settings.reminder, Date.now())); };
    tick();
    const timer = setInterval(tick, 30_000);
    const listener = AppState.addEventListener('change', (s) => { if (s === 'active') tick(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [commit, loaded, owner, settings.reminder, status]);
  const markRead = useCallback(async () => {
    if (!loaded || !owner) return false;
    return commit((prev) => {
      const next = advanceInbox(prev, settings.reminder, Date.now());
      return { ...next, messages: next.messages.map((m) => ({ ...m, read: true })) };
    });
  }, [commit, loaded, owner, settings.reminder]);
  return <Ctx.Provider value={{ messages: state?.messages ?? [], error, markRead }}>{children}</Ctx.Provider>;
}
export function useReminderInbox() {
  const value = useContext(Ctx);
  if (!value) throw new Error('ReminderInboxProvider belum tersedia');
  return value;
}
