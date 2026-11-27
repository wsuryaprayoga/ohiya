import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@clerk/expo';
import { useQueryClient } from '@tanstack/react-query';
import {
  setAuthTokenGetter, useGetDutaDashboard, useSimulateDutaSubscription, useUpdateDutaActivity,
  type DutaDashboard,
} from '@workspace/api-client-react';
import { useHydration } from '@/context/HydrationContext';

type Months = 3 | 6 | 12;
interface DutaContextValue {
  dashboard: DutaDashboard | undefined;
  months: Months;
  setMonths: (months: Months) => void;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
  simulate: (referralCode: string) => Promise<void>;
  isSimulating: boolean;
  activitySyncError: boolean;
}
const Context = createContext<DutaContextValue | null>(null);

function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'data' in error) {
    const data = error.data;
    if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string') return data.error;
  }
  return 'Belum bisa terhubung ke Duta. Periksa koneksi dan coba lagi.';
}

function localLatestDate(timestamps: number[]): string | null {
  const now = Date.now();
  const latest = timestamps.reduce((max, t) => t <= now ? Math.max(max, t) : max, 0);
  if (!latest) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(latest));
}

export function DutaProvider({ children }: { children: React.ReactNode }) {
  const { userId, isSignedIn, getToken } = useAuth();
  const { entries, status } = useHydration();
  const queryClient = useQueryClient();
  const [months, setMonths] = useState<Months>(6);
  const [syncRetry, setSyncRetry] = useState(0);
  const [syncFailureFor, setSyncFailureFor] = useState<string | null>(null);

  // Runs before query effects; includes the current Clerk bearer token on native
  // and the cross-origin Expo web preview, without putting it in local storage.
  useLayoutEffect(() => {
    setAuthTokenGetter(isSignedIn ? () => getToken() : null);
    return () => setAuthTokenGetter(null);
  }, [getToken, isSignedIn, userId]);

  useEffect(() => () => {
    queryClient.removeQueries({ queryKey: ['duta', userId] });
  }, [queryClient, userId]);

  const query = useGetDutaDashboard({ months }, {
    query: { queryKey: ['duta', userId, 'dashboard', months], enabled: Boolean(isSignedIn && userId), retry: 1, staleTime: 30_000 },
  });
  const subscription = useSimulateDutaSubscription();
  const activity = useUpdateDutaActivity();
  const updateActivity = activity.mutateAsync;
  const lastLoggedDate = useMemo(() => localLatestDate(entries.map((e) => e.timestamp)), [entries]);
  const sharing = query.data?.membership.activitySharing === true;

  useEffect(() => {
    if (!userId || !sharing || status !== 'ready') return;
    let cancelled = false;
    const owner = userId;
    updateActivity({ data: { lastLoggedDate } })
      .then(() => { if (!cancelled) setSyncFailureFor(null); })
      .catch(() => { if (!cancelled) setSyncFailureFor(owner); });
    return () => { cancelled = true; };
  }, [userId, sharing, status, lastLoggedDate, syncRetry, updateActivity]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void queryClient.invalidateQueries({ queryKey: ['duta', userId] });
        setSyncRetry((n) => n + 1);
      }
    });
    return () => listener.remove();
  }, [queryClient, userId]);

  const simulate = useCallback(async (referralCode: string) => {
    try {
      await subscription.mutateAsync({
        data: { referralCode: referralCode.trim(), consentActivity: true, simulationAcknowledged: true },
      });
      await queryClient.invalidateQueries({ queryKey: ['duta', userId] });
      setSyncRetry((n) => n + 1);
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }, [subscription.mutateAsync, queryClient, userId]);

  return (
    <Context.Provider value={{
      dashboard: isSignedIn ? query.data : undefined, months, setMonths,
      isLoading: query.isLoading, error: query.isError ? errorMessage(query.error) : null,
      refetch: () => { void query.refetch(); setSyncRetry((n) => n + 1); },
      simulate, isSimulating: subscription.isPending,
      activitySyncError: userId !== null && syncFailureFor === userId,
    }}>
      {children}
    </Context.Provider>
  );
}

export function useDuta() {
  const context = useContext(Context);
  if (!context) throw new Error('useDuta must be used inside DutaProvider');
  return context;
}
