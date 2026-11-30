import React, { useCallback, useRef, useState } from 'react';
import { RefreshControl, type RefreshControlProps } from 'react-native';
import { palette } from '@/constants/colors';

type RefreshAction = () => void | Promise<unknown>;

export function usePullToRefresh(action: RefreshAction) {
  const [refreshing, setRefreshing] = useState(false);
  const active = useRef(false);

  const onRefresh = useCallback(async () => {
    if (active.current) return;
    active.current = true;
    setRefreshing(true);
    const minimumVisible = new Promise<void>((resolve) => setTimeout(resolve, 350));
    try {
      await Promise.all([Promise.resolve().then(action), minimumVisible]);
    } catch {
      // The screen's query/context owns and displays its refresh error state.
      await minimumVisible;
    } finally {
      active.current = false;
      setRefreshing(false);
    }
  }, [action]);

  return { refreshing, onRefresh };
}

export function PullToRefreshControl({
  refreshing,
  onRefresh,
  testID,
  ...scrollViewProps
}: Omit<RefreshControlProps, 'onRefresh'> & {
  refreshing: boolean;
  onRefresh: () => void | Promise<unknown>;
  testID: string;
}) {
  return (
    <RefreshControl
      {...scrollViewProps}
      testID={testID}
      refreshing={refreshing}
      onRefresh={() => { void onRefresh(); }}
      tintColor={palette.blue}
      colors={[palette.blue]}
      progressBackgroundColor={palette.white}
    />
  );
}
