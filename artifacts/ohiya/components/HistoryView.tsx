import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '@/constants/colors';
import { useHydration } from '@/context/HydrationContext';
import {
  addDays, addMonths, BULAN, drinkLabel, fmtDayMonth, sugarLabel, fmtLiters, fmtLongDate, fmtTime, HARI_PENDEK, HydrationEntry,
  startOfDay, startOfMonth, startOfWeek, totalBetween,
} from '@/lib/hydration';
import { dailyChartAxis, dailyHistoryTimeline } from '@/lib/history-chart';
import { LogSheet } from '@/components/LogSheet';
import { PullToRefreshControl, usePullToRefresh } from '@/components/PullToRefresh';
import { formatDateRange, periodStart, shiftPeriod } from '@/lib/periods';
import { Dialog, DrinkIcon, haptic, Icon, ICONS, LoadingScreen, Press, Sheet, StorageBanner, T, Toast, useToast } from '@/components/ui';

type Mode = 'day' | 'week' | 'month';
const MODES: { k: Mode; label: string }[] = [
  { k: 'day', label: 'Harian' },
  { k: 'week', label: 'Mingguan' },
  { k: 'month', label: 'Bulanan' },
];
const CHART_H = 170;
const PLOT_WIDTH = 300;

export function HistoryView({ header }: { header?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { status, entries, settings, deleteEntry, targetFor, refresh: refreshHydration } = useHydration();
  const [detailDay, setDetailDay] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('week');
  const [anchor, setAnchor] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [editing, setEditing] = useState<HydrationEntry | null>(null);
  const [deleting, setDeleting] = useState<HydrationEntry | null>(null);
  const toast = useToast();
  const refreshPage = useCallback(async () => {
    await refreshHydration();
    setNow(Date.now());
  }, [refreshHydration]);
  const { refreshing, onRefresh } = usePullToRefresh(refreshPage);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => { clearInterval(timer); listener.remove(); };
  }, []);

  const range = useMemo(() => {
    if (mode === 'day') {
      const from = startOfDay(anchor);
      return { from, to: addDays(from, 1), label: fmtLongDate(from) };
    }
    if (mode === 'week') {
      const from = startOfWeek(anchor, settings.weekStart);
      const end = addDays(from, 6);
      return { from, to: addDays(from, 7), label: formatDateRange(from, end) };
    }
    const from = startOfMonth(anchor);
    const d = new Date(from);
    return { from, to: addMonths(from, 1), label: `${BULAN[d.getMonth()]} ${d.getFullYear()}` };
  }, [mode, anchor, settings.weekStart]);

  const bars = useMemo(() => {
    const out: { label: string; ml: number; showLabel: boolean; target: number }[] = [];
    if (mode === 'day') {
      for (let h = 0; h < 24; h += 4) {
        out.push({ label: String(h), ml: totalBetween(entries, range.from + h * 3600000, range.from + (h + 4) * 3600000), showLabel: true, target: targetFor(range.from) });
      }
    } else {
      for (let t = range.from; t < range.to; t = addDays(t, 1)) {
        const d = new Date(t);
        out.push({
          label: mode === 'week' ? HARI_PENDEK[d.getDay()] : String(d.getDate()),
          ml: totalBetween(entries, t, addDays(t, 1)),
          showLabel: mode === 'week' || d.getDate() === 1 || d.getDate() % 5 === 0,
          target: targetFor(t),
        });
      }
    }
    return out;
  }, [mode, entries, range, targetFor]);

  const dailyPoints = useMemo(
    () => dailyHistoryTimeline(entries, range.from, range.to, Math.max(now, Date.now())),
    [entries, range, now],
  );

  const list = useMemo(
    () => entries.filter((e) => e.timestamp >= range.from && e.timestamp < range.to).sort((a, b) => b.timestamp - a.timestamp),
    [entries, range],
  );
  const total = list.reduce((s, e) => s + e.amountMl, 0);
  const days = Math.round((range.to - range.from) / 86400000);
  const elapsedTargets = bars.filter((_, i) => addDays(range.from, i) <= startOfDay(now));
  const lineMl = mode === 'day' ? targetFor(range.from)
    : Math.round(elapsedTargets.reduce((sum, b) => sum + b.target, 0) / Math.max(1, elapsedTargets.length));
  const dailyAxis = dailyChartAxis(dailyPoints[dailyPoints.length - 1].ml, lineMl);
  const max = mode === 'day'
    ? dailyAxis.maxMl
    : Math.max(lineMl, ...bars.map((b) => b.ml), 1);
  const yTicks = mode === 'day'
    ? dailyAxis.ticksMl.map((ml) => ml / 1000)
    : [1, 0.75, 0.5, 0.25, 0].map((fraction) => (max * fraction) / 1000);
  const pointX = (timestamp: number) => ((timestamp - range.from) / (range.to - range.from)) * PLOT_WIDTH;
  const trendPoints = dailyPoints.map((point) => `${pointX(point.timestamp)},${CHART_H - (point.ml / max) * CHART_H}`).join(' ');
  const targetY = CHART_H - (lineMl / max) * CHART_H;
  const isFuture = range.from >= periodStart(Date.now(), mode, settings.weekStart);

  const shift = (n: number) => {
    haptic('select', settings.haptics);
    setAnchor((a) => shiftPeriod(a, mode, n, settings.weekStart));
  };

  const groups = useMemo(() => {
    const m: { day: number; items: HydrationEntry[] }[] = [];
    for (const e of list) {
      const d = startOfDay(e.timestamp);
      const g = m[m.length - 1];
      if (g && g.day === d) g.items.push(e);
      else m.push({ day: d, items: [e] });
    }
    return m;
  }, [list]);

  const topPad = Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 12;
  if (status !== 'ready' && status !== 'error') return <View style={[styles.root, { paddingTop: topPad }]}><LoadingScreen /></View>;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topPad }]}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        refreshControl={<PullToRefreshControl testID="refresh-history" refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <StorageBanner />
        {header}

        <View style={styles.seg}>
          {MODES.map((m) => (
            <Press key={m.k} testID={`mode-${m.k}`} accessibilityRole="tab" accessibilityState={{ selected: mode === m.k }} haptics="select" onPress={() => { setMode(m.k); setAnchor(Date.now()); }} style={[styles.segItem, mode === m.k && styles.segOn]}>
              <T w={mode === m.k ? 'medium' : 'regular'} style={{ fontSize: 14, color: mode === m.k ? palette.white : palette.gray }}>{m.label}</T>
            </Press>
          ))}
        </View>

        <View style={styles.nav}>
          <Press testID="prev" onPress={() => shift(-1)} style={styles.navBtn} haptics={null} accessibilityLabel="Sebelumnya">
            <Icon src={ICONS.prev} w={14} h={15} />
          </Press>
          <T w="medium" style={{ fontSize: 15, color: palette.navy, flex: 1, textAlign: 'center' }}>{range.label}</T>
          <Press testID="next" onPress={() => shift(1)} disabled={isFuture} style={styles.navBtn} haptics={null} accessibilityLabel="Berikutnya">
            <Icon src={ICONS.next} w={14} h={15} />
          </Press>
        </View>

        <View style={styles.stats}>
          <View style={styles.stat}>
            <T style={styles.statLabel}>Total</T>
            <T w="medium" style={styles.statVal}>{fmtLiters(total)} <T style={styles.statUnit}>liter</T></T>
          </View>
          <View style={styles.stat}>
            <T style={styles.statLabel}>{mode === 'day' ? 'Target harian' : 'Rata-rata / hari'}</T>
            <T w="medium" style={styles.statVal}>
              {mode === 'day' ? fmtLiters(lineMl) : fmtLiters(total / days)} <T style={styles.statUnit}>liter</T>
            </T>
          </View>
        </View>

        <View style={styles.chartCard}>
          <T style={{ fontSize: 10, color: '#214d7e', marginBottom: 6 }}>Liter</T>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ height: CHART_H, justifyContent: 'space-between', width: 28 }}>
              {yTicks.map((liters, i) => (
                <T key={`${liters}-${i}`} style={styles.axis}>{liters.toFixed(1)}</T>
              ))}
            </View>
            <View style={styles.plot}>
              {mode === 'day' ? (
                <>
                  <Svg width="100%" height={CHART_H} viewBox={`0 0 ${PLOT_WIDTH} ${CHART_H}`} preserveAspectRatio="none">
                    {yTicks.map((liters, i) => {
                      const y = CHART_H - (liters * 1000 / max) * CHART_H;
                      return <Line key={`${liters}-${i}`} x1={0} y1={y} x2={PLOT_WIDTH} y2={y} stroke={palette.lineSoft} strokeWidth={1} />;
                    })}
                    <Line x1={0} y1={targetY} x2={PLOT_WIDTH} y2={targetY} stroke={palette.blue} strokeWidth={1.5} strokeDasharray="6 4" />
                    <Polyline points={trendPoints} fill="none" stroke={palette.blueBright} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                    {dailyPoints.map((point, i) => (
                      <Circle key={i} cx={pointX(point.timestamp)} cy={CHART_H - (point.ml / max) * CHART_H} r={3.5} fill={palette.blueBright} stroke={palette.white} strokeWidth={1.5} />
                    ))}
                  </Svg>
                  <T pointerEvents="none" style={[styles.targetTag, { top: Math.max(0, targetY - 15) }]}>target</T>
                </>
              ) : (
                <>
                  <View style={[styles.targetLine, { bottom: (lineMl / max) * CHART_H }]}>
                    <T style={styles.targetTag}>target rata-rata</T>
                  </View>
                  <View style={styles.barsRow}>
                    {bars.map((b, i) => (
                      <View key={i} style={styles.barCol}>
                        <View
                          style={[
                            styles.bar,
                            { height: Math.max(b.ml ? 3 : 0, (b.ml / max) * CHART_H), maxWidth: mode === 'month' ? 7 : 22 },
                            b.ml >= b.target ? { backgroundColor: palette.blue } : null,
                          ]}
                        />
                      </View>
                    ))}
                  </View>
                </>
              )}
            </View>
          </View>
          {mode === 'day' ? (
            <View style={styles.dayXAxis}>
              {[0, 4, 8, 12, 16, 20, 24].map((hour) => (
                <T key={hour} style={[styles.axis, styles.dayXLabel, { left: `${hour / 24 * 100}%` }]}>{hour}</T>
              ))}
            </View>
          ) : (
            <View style={{ flexDirection: 'row', marginLeft: 28, marginTop: 6 }}>
              {bars.map((b, i) => (
                <T key={i} style={[styles.axis, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>{b.showLabel ? b.label : ''}</T>
              ))}
            </View>
          )}
          {mode === 'day' && range.from <= now && now < range.to ? (
            <T style={[styles.axis, { marginTop: 8, textAlign: 'right' }]}>Hari ini sampai {fmtTime(now)}</T>
          ) : null}
        </View>

        <T w="medium" style={styles.h2}>Catatan</T>
        {groups.length === 0 ? (
          <View style={styles.empty}>
            <DrinkIcon type="water" size={42} />
            <T w="medium" style={{ fontSize: 16, color: palette.ink, marginTop: 10 }}>Belum ada catatan</T>
            <T style={{ fontSize: 13, color: palette.gray, textAlign: 'center', marginTop: 4 }}>
              Catatan minum di periode ini akan muncul di sini. Catat dari tab Hari ini.
            </T>
          </View>
        ) : (
          mode !== 'day' ? (
            <View style={styles.dayGrid}>
              {groups.map((g) => {
                const dayTotal = g.items.reduce((sum, e) => sum + e.amountMl, 0);
                const tgt = targetFor(g.day);
                return (
                  <Press key={g.day} testID={`day-card-${g.day}`} accessibilityLabel={`Rincian ${fmtLongDate(g.day)}`} haptics="light" scaleTo={0.98} onPress={() => setDetailDay(g.day)} style={styles.dayCard}>
                    <T style={{ fontSize: 12, color: palette.slate }}>{HARI_PENDEK[new Date(g.day).getDay()]}, {fmtDayMonth(g.day)}</T>
                    <T w="medium" style={{ fontSize: 22, color: palette.navy, marginTop: 2 }}>{fmtLiters(dayTotal)}<T style={{ fontSize: 12, color: palette.gray }}> L</T></T>
                    <View style={styles.dayTrack}><View style={[styles.dayFill, { width: `${Math.min(100, (dayTotal / tgt) * 100)}%` }, dayTotal >= tgt && { backgroundColor: palette.blue }]} /></View>
                    <T style={{ fontSize: 11, color: palette.gray, marginTop: 4 }}>{g.items.length} catatan · {Math.round((dayTotal / tgt) * 100)}%</T>
                  </Press>
                );
              })}
            </View>
          ) : groups.map((g) => (
            <View key={g.day} style={{ marginBottom: 14 }}>
              {mode !== 'day' ? (
                <T style={styles.groupLabel}>
                  {fmtDayMonth(g.day)} - {fmtLiters(g.items.reduce((s, e) => s + e.amountMl, 0))} L
                </T>
              ) : null}
              <View style={styles.listCard}>
                {g.items.map((e, i) => (
                  <View key={e.id}>
                    {i > 0 ? <View style={styles.divider} /> : null}
                    <View style={styles.entry}>
                      <View style={styles.entryIcon}><DrinkIcon type={e.drinkType} size={26} /></View>
                      <View style={{ flex: 1 }}>
                        <T style={{ fontSize: 15, color: palette.gray }}>{fmtTime(e.timestamp)}</T>
                        <T w="light" style={{ fontSize: 12, color: palette.gray }}>{drinkLabel(e.drinkType)}{sugarLabel(e.sugar) ? ` · ${sugarLabel(e.sugar)}` : ''}</T>
                      </View>
                      <View pointerEvents="none" style={styles.amountOverlay}>
                        <T style={{ fontSize: 22, color: palette.navy }}>{e.amountMl}<T style={{ fontSize: 14 }}> ml</T></T>
                      </View>
                      <Press testID={`edit-${e.id}`} accessibilityLabel="Ubah catatan" onPress={() => setEditing(e)} style={styles.act}>
                        <Feather name="edit-2" size={16} color={palette.blue} />
                      </Press>
                      <Press testID={`delete-${e.id}`} accessibilityLabel="Hapus catatan" onPress={() => setDeleting(e)} style={[styles.act, { backgroundColor: palette.dangerSoft }]}>
                        <Feather name="trash-2" size={16} color={palette.danger} />
                      </Press>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <DayDetailSheet
        day={detailDay}
        entries={detailDay == null ? [] : entries.filter((e) => startOfDay(e.timestamp) === detailDay).sort((a, b) => a.timestamp - b.timestamp)}
        target={detailDay == null ? 0 : targetFor(detailDay)}
        onClose={() => setDetailDay(null)}
        onEdit={(e) => { setDetailDay(null); setEditing(e); }}
        onDelete={(e) => { setDetailDay(null); setDeleting(e); }}
      />
      <LogSheet
        visible={!!editing}
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={(ok, msg) => toast.show(msg, ok ? 'ok' : 'err')}
      />
      <Dialog
        visible={!!deleting}
        title="Hapus catatan?"
        message={deleting ? `${deleting.amountMl} ml ${drinkLabel(deleting.drinkType)} pukul ${fmtTime(deleting.timestamp)}, ${fmtDayMonth(deleting.timestamp)} akan dihapus permanen dari perangkat ini.` : ''}
        confirmLabel="Hapus"
        cancelLabel="Batal"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          const target = deleting;
          setDeleting(null);
          if (!target) return;
          const ok = await deleteEntry(target.id);
          toast.show(ok ? 'Catatan dihapus' : 'Gagal menghapus', ok ? 'ok' : 'err');
        }}
      />
      <Toast msg={toast.msg} bottom={24} />
    </View>
  );
}

function DayDetailSheet({ day, entries, target, onClose, onEdit, onDelete }: {
  day: number | null; entries: HydrationEntry[]; target: number; onClose: () => void;
  onEdit: (e: HydrationEntry) => void; onDelete: (e: HydrationEntry) => void;
}) {
  const total = entries.reduce((sum, e) => sum + e.amountMl, 0);
  const byType = new Map<string, { ml: number; n: number }>();
  for (const e of entries) {
    const k = drinkLabel(e.drinkType);
    const cur = byType.get(k) ?? { ml: 0, n: 0 };
    byType.set(k, { ml: cur.ml + e.amountMl, n: cur.n + 1 });
  }
  return (
    <Sheet visible={day != null} onClose={onClose} title={day != null ? fmtLongDate(day) : ''}>
      <ScrollView style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false}>
        <View style={styles.detailHead}>
          <T style={{ fontSize: 12, color: palette.slate }}>Total hari ini</T>
          <T w="semibold" style={{ fontSize: 28, color: palette.navy }}>{total.toLocaleString('id-ID')} ml</T>
          <T style={{ fontSize: 12, color: palette.gray }}>Target {target.toLocaleString('id-ID')} ml · {target ? Math.round((total / target) * 100) : 0}%</T>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {[...byType.entries()].map(([k, v]) => (
            <View key={k} style={styles.typeChip}><T style={{ fontSize: 12, color: palette.blueDeep }}>{k} {v.ml.toLocaleString('id-ID')} ml ({v.n}x)</T></View>
          ))}
        </View>
        {entries.map((e) => (
          <View key={e.id} style={styles.entry}>
            <View style={styles.entryIcon}><DrinkIcon type={e.drinkType} size={24} /></View>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 14, color: palette.ink }}>{drinkLabel(e.drinkType)} · {e.amountMl} ml</T>
              <T w="light" style={{ fontSize: 12, color: palette.gray }}>
                {fmtTime(e.timestamp)}{e.drinkType === 'water' ? '' : ` · ${sugarLabel(e.sugar) ?? 'Gula tidak dicatat'}`}
              </T>
            </View>
            <Press testID={`detail-edit-${e.id}`} accessibilityLabel="Ubah catatan" onPress={() => onEdit(e)} style={styles.act}>
              <Feather name="edit-2" size={15} color={palette.blue} />
            </Press>
            <Press testID={`detail-delete-${e.id}`} accessibilityLabel="Hapus catatan" onPress={() => onDelete(e)} style={[styles.act, { backgroundColor: palette.dangerSoft }]}>
              <Feather name="trash-2" size={15} color={palette.danger} />
            </Press>
          </View>
        ))}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dayCard: { width: '48%', flexGrow: 1, borderWidth: 1, borderColor: palette.lineSoft, borderRadius: 16, padding: 12, backgroundColor: palette.white },
  dayTrack: { height: 6, borderRadius: 4, backgroundColor: palette.track, marginTop: 8, overflow: 'hidden' },
  dayFill: { height: 6, borderRadius: 4, backgroundColor: palette.trackFill },
  detailHead: { backgroundColor: palette.mist, borderRadius: 16, padding: 14, marginBottom: 10 },
  typeChip: { backgroundColor: palette.mist, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  root: { flex: 1, backgroundColor: palette.white },
  content: { paddingHorizontal: 20, paddingBottom: 40 },
  h1: { fontSize: 28, color: palette.navy, marginBottom: 14 },
  h2: { fontSize: 18, color: palette.ink, marginTop: 22, marginBottom: 12 },
  seg: { flexDirection: 'row', gap: 7 },
  segItem: { flex: 1, minHeight: 40, borderRadius: 10, backgroundColor: palette.chip, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: palette.blue },
  nav: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  navBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: 12, marginTop: 16 },
  stat: { flex: 1, backgroundColor: palette.mist, borderRadius: 15, padding: 14 },
  statLabel: { fontSize: 13, color: palette.gray },
  statVal: { fontSize: 26, color: palette.blue, marginTop: 2 },
  statUnit: { fontSize: 13, color: palette.gray },
  chartCard: { marginTop: 14, borderWidth: 1, borderColor: palette.lineSoft, borderRadius: 20, padding: 14 },
  axis: { fontSize: 10, color: palette.chartLabel },
  barsRow: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 1, borderBottomColor: palette.lineSoft },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '70%', backgroundColor: palette.blueBright, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  targetLine: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: palette.blue },
  plot: { flex: 1, height: CHART_H, position: 'relative' },
  targetTag: { position: 'absolute', right: 0, top: -14, fontSize: 9, color: palette.blue, backgroundColor: palette.white, paddingHorizontal: 3 },
  dayXAxis: { position: 'relative', height: 14, marginLeft: 28, marginTop: 6 },
  dayXLabel: { position: 'absolute', width: 24, marginLeft: -12, textAlign: 'center' },
  groupLabel: { fontSize: 13, color: palette.gray, marginBottom: 6 },
  listCard: { borderWidth: 1, borderColor: palette.line, borderRadius: 15 },
  divider: { height: 1, backgroundColor: palette.line, marginHorizontal: 14 },
  entry: { position: 'relative', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  amountOverlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  entryIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center' },
  act: { width: 38, height: 36, backgroundColor: palette.mist, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', padding: 28, backgroundColor: palette.mist, borderRadius: 20 },
});
