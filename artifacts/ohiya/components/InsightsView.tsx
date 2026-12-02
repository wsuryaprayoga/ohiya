import React, { useCallback, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '@/constants/colors';
import { useHydration } from '@/context/HydrationContext';
import { addDays, dateKey, fmtMl, startOfDay } from '@/lib/hydration';
import { BUCKETS, weeklyInsight } from '@/lib/insights';
import { formatDateRange, periodStart, shiftPeriod } from '@/lib/periods';
import { DrinkIcon, haptic, Icon, ICONS, LoadingScreen, Press, StorageBanner, T } from '@/components/ui';
import { PullToRefreshControl, usePullToRefresh } from '@/components/PullToRefresh';
import { useSteps } from '@/context/StepsContext';
import { activityWeatherInsight } from '@/lib/activity-insights';
import { useHistoricalWeather } from '@/hooks/useHistoricalWeather';

export function InsightsView({ header }: { header?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { status, entries, settings, targetFor, refresh: refreshHydration } = useHydration();
  const steps = useSteps();
  const [anchor, setAnchor] = useState(() => Date.now());
  const w = useMemo(() => weeklyInsight(entries, targetFor, settings.weekStart, anchor), [entries, targetFor, settings.weekStart, anchor]);
  const lastCompleteDay = addDays(startOfDay(Date.now()), -1);
  const selectedEndDay = addDays(w.to, -1);
  const weatherEndDay = Math.min(lastCompleteDay, selectedEndDay);
  const weatherStartDate = weatherEndDay >= w.from ? dateKey(w.from) : null;
  const weatherEndDate = weatherEndDay >= w.from ? dateKey(weatherEndDay) : null;
  const weatherHistory = useHistoricalWeather(weatherStartDate, weatherEndDate);
  const activityWeather = useMemo(() => {
    if (!weatherStartDate || !weatherEndDate) return { matchedDays: 0, groups: [] };
    return activityWeatherInsight({
      steps: steps.stepHistory,
      entries,
      weather: weatherHistory.days,
      targetFor,
      startDate: weatherStartDate,
      endDate: weatherEndDate,
    });
  }, [steps.stepHistory, entries, weatherHistory.days, targetFor, weatherStartDate, weatherEndDate]);
  const refreshPage = useCallback(() => refreshHydration(), [refreshHydration]);
  const { refreshing, onRefresh } = usePullToRefresh(refreshPage);
  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;
  if (status !== 'ready' && status !== 'error') return <View style={[styles.root, { paddingTop: topPad }]}><LoadingScreen /></View>;

  const hasData = w.entries.length > 0;
  const pctTarget = Math.round((w.avgDaily / w.avgTarget) * 100);
  const delta = w.score != null && w.prevScore != null ? w.score - w.prevScore : null;
  const isCurrent = w.from >= periodStart(Date.now(), 'week', settings.weekStart);
  const shift = (n: number) => {
    haptic('select', settings.haptics);
    setAnchor((a) => shiftPeriod(a, 'week', n, settings.weekStart));
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topPad }]}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        refreshControl={<PullToRefreshControl testID="refresh-insights" refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <StorageBanner />
        {header}
        <View style={styles.nav}>
          <T w="medium" style={{ fontSize: 15, color: palette.navy, flex: 1 }}>
            {formatDateRange(w.from, addDays(w.to, -1))}
          </T>
          <Press testID="ins-prev" haptics={null} onPress={() => shift(-1)} style={styles.navBtn} accessibilityLabel="Minggu sebelumnya">
            <Icon src={ICONS.prev} w={13} h={14} />
          </Press>
          <Press testID="ins-next" haptics={null} disabled={isCurrent} onPress={() => shift(1)} style={styles.navBtn} accessibilityLabel="Minggu berikutnya">
            <Icon src={ICONS.next} w={13} h={14} />
          </Press>
        </View>

        <View style={styles.scoreCard}>
          <T w="medium" style={{ fontSize: 14, color: palette.gray }}>Progres Target Minuman Tercatat</T>
          <T w="semibold" style={{ fontSize: 34, color: palette.gray, lineHeight: 46 }}>
            {w.score ?? '-'}<T style={{ fontSize: 16, color: palette.gray }}>/100</T>
          </T>
          {delta != null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={[styles.deltaDot, delta < 0 && { backgroundColor: palette.danger, transform: [{ rotate: '180deg' }] }]}>
                <Icon src={ICONS.arrowUp} w={8} h={8} />
              </View>
              <T w="medium" style={{ fontSize: 11, color: palette.gray }}>
                {Math.abs(delta)} poin {delta >= 0 ? 'lebih tinggi' : 'lebih rendah'} · sampel {w.recordedDays} vs {w.prevRecordedDays} hari tercatat
              </T>
            </View>
          ) : (
            <T style={{ fontSize: 11, color: palette.gray }}>
              {hasData ? 'Belum ada catatan periode sebelumnya yang sebanding.' : 'Progres muncul setelah kamu mencatat minum minggu ini.'}
            </T>
          )}
        </View>

        <View style={styles.row2}>
          <View style={styles.avgCard}>
            <T w="medium" style={{ color: palette.white, fontSize: 14 }}>Rata-rata Minuman Tercatat</T>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 8 }}>
              <T w="semibold" style={{ color: palette.white, fontSize: 32 }}>{hasData ? fmtMl(w.avgDaily) : '—'}</T>
              <T w="medium" style={{ color: palette.paleBlue, fontSize: 13 }}>ml / hari</T>
            </View>
            <View style={{ flex: 1 }} />
            <View style={styles.trackDark}>
              <View style={[styles.fillWhite, { width: `${Math.min(100, pctTarget)}%` }]} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
              <T w="medium" style={{ color: palette.white, fontSize: 11 }}>{hasData ? `${pctTarget}% target` : 'Belum ada data'}</T>
              <T style={{ color: palette.paleBlue, fontSize: 11 }}>{w.recordedDays} hari tercatat</T>
            </View>
          </View>
          <View style={styles.servingCard}>
            <T style={{ fontSize: 13, color: palette.gray }}>Takaran Rata-rata</T>
            <View style={{ flex: 1, justifyContent: 'center' }}>
              <T w="medium" style={{ fontSize: 24, color: palette.navy }}>
                {w.avgServing ?? '-'}<T style={{ fontSize: 12, color: palette.navy }}> ml / sajian</T>
              </T>
              <T w="light" style={{ fontSize: 11, color: palette.navy, marginTop: 6 }}>Dari {w.entries.length} catatan</T>
            </View>
            {w.avgServing ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <DrinkIcon type="water" size={24} />
                <T w="light" style={{ fontSize: 11, color: palette.navy, flex: 1 }}>
                  {w.avgServing < 200 ? 'Lebih kecil dari gelas kecil' : w.avgServing <= 300 ? 'Setara gelas kecil' : 'Lebih dari gelas kecil'}
                </T>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.card}>
          <T w="medium" style={styles.cardLabel}>Waktu Paling Sering Minum</T>
          <T w="semibold" style={styles.big}>{w.commonBucket ?? 'Belum ada'}</T>
          <T style={styles.cardSub}>
            {w.commonBucket ? `${Math.round(w.bucketShare[w.commonBucket] * 100)}% dari seluruh catatan minum` : 'Catat minum untuk melihat pola waktumu.'}
          </T>
          <View style={{ flexDirection: 'row', gap: 7, marginTop: 16 }}>
            {BUCKETS.map((b) => {
              const on = b === w.commonBucket;
              return (
                <View key={b} style={{ flex: 1, gap: 6 }}>
                  <View style={styles.bucketTrack}>
                    <View style={[styles.bucketFill, { width: `${Math.round(w.bucketShare[b] * 100)}%` }, on && { backgroundColor: '#246bdb' }]} />
                  </View>
                  <T w={on ? 'semibold' : 'regular'} style={{ fontSize: 10, color: on ? '#246bdb' : palette.slate }}>
                    {b} {Math.round(w.bucketShare[b] * 100)}%
                  </T>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <T w="medium" style={styles.cardLabel}>Rata-rata Jeda Antar Minum</T>
          <T style={styles.cardSub}>Berdasarkan catatan minum selama minggu yang dipilih.</T>
          {w.avgGapHours != null && w.commonGapWindow ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <T w="semibold" style={styles.big}>{w.avgGapHours.toFixed(1).replace('.', ',')}</T>
                <T w="medium" style={{ fontSize: 13, color: palette.slate }}>jam</T>
              </View>
              <T w="medium" style={{ fontSize: 12, color: palette.ink, marginTop: 8 }}>
                Paling sering: {String(w.commonGapWindow.fromHour).padStart(2, '0')}.00–{String(w.commonGapWindow.toHour).padStart(2, '0')}.00
              </T>
              <T style={[styles.cardSub, { marginTop: 4 }]}>{w.gapCount} jeda tercatat · rentang ini {w.commonGapWindow.count} kali</T>
            </>
          ) : (
            <T style={[styles.cardSub, { marginTop: 8 }]}>Belum cukup catatan berurutan pada hari yang sama minggu ini.</T>
          )}
        </View>

        <View style={styles.row2}>
          <View style={[styles.card, styles.half]}>
            <T w="medium" style={{ fontSize: 14, color: palette.gray }}>Asupan Utama</T>
            <T w="semibold" style={{ fontSize: 26, color: palette.ink, marginTop: 6 }} numberOfLines={1}>{w.topDrink?.label ?? '-'}</T>
            <T style={{ fontSize: 12, color: palette.gray, marginTop: 4 }}>
              {w.topDrink ? `${Math.round(w.topDrink.share * 100)}% dari total ${(w.topDrink.ml / 1000).toFixed(1).replace('.', ',')} liter` : 'Belum ada data'}
            </T>
            <View style={[styles.track, { marginTop: 12 }]}>
              <View style={[styles.trackFill, { width: `${Math.round((w.topDrink?.share ?? 0) * 100)}%` }]} />
            </View>
          </View>
          <View style={[styles.card, styles.half]}>
            <T w="medium" style={{ fontSize: 14, color: palette.gray }}>Target Tercapai</T>
            <T w="semibold" style={{ fontSize: 26, color: palette.ink, marginTop: 6 }}>{w.daysMet}<T style={{ fontSize: 14, color: palette.gray }}> / {w.daysElapsed || 7} hari</T></T>
            <T style={{ fontSize: 12, color: palette.gray, marginTop: 4 }}>Hari dengan volume tercatat memenuhi target pilihanmu</T>
            <View style={[styles.track, { marginTop: 12 }]}>
              <View style={[styles.trackFill, { width: `${w.daysElapsed ? Math.round((w.daysMet / w.daysElapsed) * 100) : 0}%` }]} />
            </View>
          </View>
        </View>

        <View testID="walking-insight" style={styles.card}>
          <T w="medium" style={styles.cardLabel}>Aktivitas jalan, minuman & cuaca</T>
          {weatherHistory.loading ? (
            <T style={[styles.cardSub, { marginTop: 8 }]}>Memuat cuaca historis.</T>
          ) : activityWeather.groups.length ? (
            <>
              <T style={[styles.cardSub, { marginTop: 6 }]}>Minuman tercatat dibanding target pada hari dengan data yang cocok.</T>
              {activityWeather.groups.map((group) => (
                <View key={group.key} style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: palette.mistBorder }}>
                  <T w="medium" style={{ fontSize: 14, color: palette.navy }}>{group.label}</T>
                  <T w="medium" style={{ fontSize: 13, color: palette.ink, marginTop: 5 }}>
                    Minuman tercatat: {group.intakeCategory === 'target' ? 'target tercapai' : group.intakeCategory}
                  </T>
                  {group.commonWeather || group.averageTemperatureC != null ? (
                    <T style={[styles.cardSub, { marginTop: 4 }]}>
                      Cuaca: {group.commonWeather ?? 'tercatat'}
                      {group.averageTemperatureC != null
                        ? ` · rata-rata ${group.averageTemperatureC.toLocaleString('id-ID', { maximumFractionDigits: 1 })}°C${group.averageTemperatureC >= 30 ? ', cenderung panas' : ''}`
                        : ''}
                    </T>
                  ) : null}
                  <T style={[styles.cardSub, { marginTop: 4 }]}>{group.matchedDays} hari cocok</T>
                </View>
              ))}
            </>
          ) : (
            <T style={[styles.cardSub, { marginTop: 8 }]}>
              {weatherHistory.failed ? 'Cuaca historis belum tersedia.' : 'Belum cukup hari dengan data yang cocok.'}
            </T>
          )}
        </View>

        <View style={styles.card}>
          <T w="medium" style={styles.cardLabel}>Komposisi Minuman Tercatat</T>
          {hasData ? (
            w.composition.map((c) => (
              <View key={c.type} style={styles.compRow}>
                <DrinkIcon type={c.type} size={22} />
                <T style={{ width: 62, fontSize: 13, color: palette.ink }}>{c.label}</T>
                <View style={[styles.track, { flex: 1 }]}>
                  <View style={[styles.trackFill, { width: `${Math.round(c.share * 100)}%` }, c.type === 'water' && { backgroundColor: palette.blue }]} />
                </View>
                <T style={{ width: 70, textAlign: 'right', fontSize: 12, color: palette.gray }}>{fmtMl(c.ml)} ml</T>
              </View>
            ))
          ) : (
            <T style={[styles.cardSub, { marginTop: 8 }]}>Komposisi muncul setelah ada catatan minggu ini.</T>
          )}
        </View>

        <T w="medium" style={{ fontSize: 15, color: palette.navy, marginTop: 20, marginBottom: 10 }}>Rekomendasi</T>
        {w.recommendations.length ? (
          w.recommendations.map((r, i) => (
            <View key={i} style={styles.rec}>
              <T style={{ fontSize: 13, color: palette.navy, lineHeight: 18 }}>{r}</T>
            </View>
          ))
        ) : (
          <View style={styles.rec}>
            <T style={{ fontSize: 13, color: palette.gray, lineHeight: 18 }}>
              Rekomendasi disusun dari catatanmu sendiri. Catat minum beberapa kali minggu ini untuk mendapatkannya.
            </T>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.white },
  content: { paddingHorizontal: 18, paddingBottom: 40 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  navBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center' },
  scoreCard: { backgroundColor: palette.mist, borderRadius: 15, padding: 20, gap: 2 },
  deltaDot: { width: 15, height: 15, borderRadius: 8, backgroundColor: palette.success, alignItems: 'center', justifyContent: 'center' },
  row2: { flexDirection: 'row', gap: 8, marginTop: 10 },
  avgCard: { flex: 1.4, backgroundColor: palette.blue, borderRadius: 20, padding: 16, minHeight: 230 },
  trackDark: { height: 7, borderRadius: 8, backgroundColor: '#5590e7', overflow: 'hidden' },
  fillWhite: { height: 7, borderRadius: 8, backgroundColor: palette.white },
  servingCard: { flex: 1, borderWidth: 1, borderColor: palette.line, borderRadius: 15, padding: 14 },
  card: { borderWidth: 1, borderColor: palette.lineSoft, borderRadius: 20, padding: 16, marginTop: 12 },
  half: { flex: 1, marginTop: 0, borderColor: palette.line, borderRadius: 15 },
  cardLabel: { fontSize: 14, color: palette.slate, marginBottom: 4 },
  big: { fontSize: 32, color: palette.ink, lineHeight: 44 },
  cardSub: { fontSize: 12, color: palette.slate },
  bucketTrack: { height: 6, borderRadius: 4, backgroundColor: '#f1f5fa', overflow: 'hidden' },
  bucketFill: { height: 6, borderRadius: 4, backgroundColor: '#bcd0ea' },
  track: { height: 7, borderRadius: 8, backgroundColor: palette.track, overflow: 'hidden' },
  trackFill: { height: 7, borderRadius: 8, backgroundColor: palette.trackFill },
  compRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  rec: { borderWidth: 1, borderColor: palette.line, borderRadius: 15, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 6 },
});
