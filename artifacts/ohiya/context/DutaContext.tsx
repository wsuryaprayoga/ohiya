import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAppIdentity } from '@/context/AppIdentityContext';
import {
  setAuthTokenGetter, useGetDutaDashboard, useSimulateDutaSubscription, useUpdateDutaActivity,
  type DutaDashboard,
} from '@workspace/api-client-react';
import { useHydration } from '@/context/HydrationContext';

type Months = 3 | 6 | 12;
interface DutaContextValue {
  dashboard: DutaDashboard | undefined;
  isDemo: boolean;
  months: Months;
  setMonths: (months: Months) => void;
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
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

function createDemoDashboard(months: Months): DutaDashboard {
  const now = new Date();
  const recruitsByMonth = [1, 0, 2, 1, 2, 0, 1, 1, 2, 1, 1, 0];
  const networkByMonth = [0, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0];
  const chart = recruitsByMonth.map((recruits, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + index, 1));
    return {
      month: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`,
      recruits,
      network: networkByMonth[index],
    };
  }).slice(-months);

  return {
    membership: {
      referralCode: 'DEMO-SATRIA',
      joinedAt: new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000).toISOString(),
      activeUntil: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      active: true,
      premiumActive: true,
      currentPeriod: 2,
      simulation: true,
      monthlyFeeIdr: 30_000,
      activitySharing: false,
    },
    recruits: 12,
    network: 7,
    activeRecruits: 9,
    activeNetwork: 5,
    activeRecruitsPercent: 75,
    activeNetworkPercent: 71.4,
    commissionIdr: 22_000,
    recruitCommissionIdr: 20_000,
    networkCommissionIdr: 2_000,
    activityWindowDays: 7,
    chart,
  };
}

export function DutaProvider({ children }: { children: React.ReactNode }) {
  const { userId, isSignedIn, getToken, isDemo } = useAppIdentity();
  const { entries, status } = useHydration();
  const queryClient = useQueryClient();
  const [months, setMonths] = useState<Months>(6);
  const [syncRetry, setSyncRetry] = useState(0);
  const [syncFailureFor, setSyncFailureFor] = useState<string | null>(null);
  const demoDashboard = useMemo(() => createDemoDashboard(months), [months]);

  // Web uses same-origin Clerk cookies. Only native clients need bearer tokens.
  useLayoutEffect(() => {
    setAuthTokenGetter(Platform.OS !== 'web' && !isDemo && isSignedIn ? () => getToken() : null);
    return () => setAuthTokenGetter(null);
  }, [getToken, isDemo, isSignedIn, userId]);

  useEffect(() => () => {
    queryClient.removeQueries({ queryKey: ['duta', userId] });
  }, [queryClient, userId]);

  const query = useGetDutaDashboard({ months }, {
    query: { queryKey: ['duta', userId, 'dashboard', months], enabled: Boolean(!isDemo && isSignedIn && userId), retry: 1, staleTime: 30_000 },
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
    if (isDemo) return;
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void queryClient.invalidateQueries({ queryKey: ['duta', userId] });
        setSyncRetry((n) => n + 1);
      }
    });
    return () => listener.remove();
  }, [isDemo, queryClient, userId]);

  const simulate = useCallback(async (referralCode: string) => {
    if (isDemo) throw new Error('Data Duta hanya tersedia saat login aktif.');
    try {
      await subscription.mutateAsync({
        data: { referralCode: referralCode.trim(), consentActivity: true, simulationAcknowledged: true },
      });
      await queryClient.invalidateQueries({ queryKey: ['duta', userId] });
      setSyncRetry((n) => n + 1);
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }, [isDemo, subscription.mutateAsync, queryClient, userId]);

  return (
    <Context.Provider value={{
      dashboard: isDemo ? demoDashboard : isSignedIn ? query.data : undefined, isDemo, months, setMonths,
      isLoading: !isDemo && query.isLoading, error: !isDemo && query.isError ? errorMessage(query.error) : null,
      refetch: async () => {
        if (!isDemo) {
          await query.refetch();
          setSyncRetry((n) => n + 1);
        }
      },
      simulate, isSimulating: subscription.isPending,
      activitySyncError: !isDemo && userId !== null && syncFailureFor === userId,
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
