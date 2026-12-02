import { useMemo, useState } from "react";
import {
  Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { AdminBusinessAnalytics, BusinessSegmentDimension } from "@workspace/api-client-react";
import { BizFrame, DRINK_COLORS, ExportButton, OHIYA, Seg, TipBox, hrs, label, ml, num, pct } from "./shared";
import type { ExportFn } from "./shared";

type Common = { data?: AdminBusinessAnalytics; loading: boolean; error: boolean; isDark: boolean; onAudit: ExportFn; onRetry: () => void };
const axis = (isDark: boolean) => ({ grid: isDark ? "rgba(255,255,255,0.08)" : "#e7e9e8", tick: isDark ? "#a1abb4" : "#748087" });

export function ActivityChart({ data, loading, error, isDark, onAudit, onRetry }: Common) {
  const rows = data?.activity ?? [];
  const a = axis(isDark);
  return <BizFrame kicker="DAU · MAU" title="Pengguna aktif harian & MAU bergulir" loading={loading} error={error} onRetry={onRetry}
    empty={!rows.some((r) => r.dau > 0 || r.mau > 0)} emptyDetail="Belum ada akun berizin yang aktif pada rentang ini."
    actions={<ExportButton dataset="activity" rows={rows} filename="business-dau-mau.csv" onAudit={onAudit} title="DAU dan MAU" />}
    note="Hanya akun analitik berizin. MAU = pengguna unik 30 hari bergulir hingga tanggal tersebut (WIB).">
    <ResponsiveContainer width="100%" height={260} debounce={0}><ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
      <CartesianGrid strokeDasharray="3 3" stroke={a.grid} vertical={false} />
      <XAxis dataKey="date" tick={{ fontSize: 11, fill: a.tick }} stroke={a.tick} minTickGap={28} tickFormatter={(v: string) => v.slice(5)} />
      <YAxis tick={{ fontSize: 11, fill: a.tick }} stroke={a.tick} allowDecimals={false} />
      <Tooltip content={<TipBox />} isAnimationActive={false} cursor={{ fill: "rgba(7,137,160,0.06)" }} /><Legend wrapperStyle={{ fontSize: 12 }} />
      <Bar dataKey="dau" name="DAU" fill={OHIYA.teal} fillOpacity={0.75} radius={[3, 3, 0, 0]} isAnimationActive={false} />
      <Line dataKey="mau" name="MAU bergulir" stroke={OHIYA.amber} strokeWidth={2.2} dot={false} isAnimationActive={false} />
    </ComposedChart></ResponsiveContainer>
  </BizFrame>;
}

export function HydrationChart({ data, loading, error, isDark, onAudit, onRetry }: Common) {
  const rows = data?.hydration ?? [];
  const a = axis(isDark);
  return <BizFrame kicker={`Hidrasi · ${label(data?.period ?? "day")}`} title="Rata-rata volume minum" loading={loading} error={error} onRetry={onRetry}
    empty={!rows.some((r) => r.recordingDays > 0)}
    actions={<ExportButton dataset="hydration" rows={rows} filename={`hydration-${data?.period ?? "day"}.csv`} onAudit={onAudit} title="hidrasi" />}
    note="Harian = total ml / hari-pengguna tercatat. Per periode = total ml / pengguna dalam periode. Periode awal/akhir bisa parsial terpotong rentang.">
    <ResponsiveContainer width="100%" height={260} debounce={0}><ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -6 }}>
      <defs><linearGradient id="bizHyd" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={OHIYA.teal} stopOpacity={0.35} /><stop offset="100%" stopColor={OHIYA.teal} stopOpacity={0.02} /></linearGradient></defs>
      <CartesianGrid strokeDasharray="3 3" stroke={a.grid} vertical={false} />
      <XAxis dataKey="period" tick={{ fontSize: 11, fill: a.tick }} stroke={a.tick} minTickGap={24} />
      <YAxis tick={{ fontSize: 11, fill: a.tick }} stroke={a.tick} tickFormatter={(v: number) => ml(v)} width={64} />
      <Tooltip content={<TipBox fmt={(_, v) => ml(v)} />} isAnimationActive={false} /><Legend wrapperStyle={{ fontSize: 12 }} />
      <Area dataKey="avgDailyMl" name="Rata-rata harian" stroke={OHIYA.teal} fill="url(#bizHyd)" strokeWidth={2.2} connectNulls={false} isAnimationActive={false} />
      {data?.period !== "day" && <Line dataKey="avgPeriodMl" name="Per pengguna per periode" stroke={OHIYA.deep} strokeDasharray="4 3" strokeWidth={1.8} dot={false} connectNulls={false} isAnimationActive={false} />}
    </ComposedChart></ResponsiveContainer>
  </BizFrame>;
}

export function DrinkDonut({ data, loading, error, onAudit, onRetry }: Common) {
  const periods = useMemo(() => Array.from(new Set((data?.drinks ?? []).map((d) => d.period))), [data]);
  const [sel, setSel] = useState<string>("all");
  const active = sel !== "all" && periods.includes(sel) ? sel : "all";
  const slices = useMemo(() => {
    const src = (data?.drinks ?? []).filter((d) => active === "all" || d.period === active);
    const map = new Map<string, { type: string; ml: number; count: number }>();
    src.forEach((d) => { const m = map.get(d.type) ?? { type: d.type, ml: 0, count: 0 }; m.ml += d.ml; m.count += d.count; map.set(d.type, m); });
    const total = Array.from(map.values()).reduce((s, x) => s + x.ml, 0);
    return Array.from(map.values()).filter((x) => x.ml > 0).sort((x, y) => y.ml - x.ml).map((x) => ({ ...x, share: total ? (x.ml / total) * 100 : 0 }));
  }, [data, active]);
  const total = slices.reduce((s, x) => s + x.ml, 0);
  const [hover, setHover] = useState<number | null>(null);
  return <BizFrame kicker="Komposisi" title="Proporsi minuman berdasarkan volume" loading={loading} error={error} onRetry={onRetry} empty={(data?.drinks ?? []).every((d) => d.ml === 0)}
    actions={<ExportButton dataset="drinks" rows={data?.drinks ?? []} filename="drink-mix.csv" onAudit={onAudit} title="komposisi minuman" />}
    note="Persentase dari total ml tercatat, bukan jumlah gelas.">
    <div className="mb-2 flex items-center gap-2">
      <select value={active} onChange={(e) => setSel(e.target.value)} className="h-7 rounded-md border border-input bg-background px-2 text-xs" data-testid="select-drink-period" aria-label="Pilih periode komposisi">
        <option value="all">Seluruh rentang</option>{periods.map((p) => <option key={p} value={p}>{p}</option>)}
      </select>
    </div>
    <div className="grid items-center gap-3 sm:grid-cols-[200px_1fr]">
      <div className="relative h-[200px]">
        <ResponsiveContainer width="100%" height={200} debounce={0}><PieChart>
          <Pie data={slices} dataKey="ml" nameKey="type" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="none" isAnimationActive={false} onMouseEnter={(_, i) => setHover(i)} onMouseLeave={() => setHover(null)}>
            {slices.map((s, i) => <Cell key={s.type} fill={DRINK_COLORS[s.type] ?? OHIYA.slate} fillOpacity={hover == null || hover === i ? 1 : 0.35} />)}
          </Pie>
        </PieChart></ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div><p className="font-display text-lg font-extrabold">{hover != null && slices[hover] ? pct(slices[hover].share) : ml(total)}</p><p className="text-[10px] text-muted-foreground">{hover != null && slices[hover] ? label(slices[hover].type) : "total volume"}</p></div>
        </div>
      </div>
      <ul className="space-y-1">{slices.map((s, i) => <li key={s.type} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={`flex items-center gap-2 rounded-md px-2 py-1 text-xs transition-colors ${hover === i ? "bg-secondary" : ""}`}>
        <span className="size-2.5 rounded-sm" style={{ background: DRINK_COLORS[s.type] }} /><span className="font-medium">{label(s.type)}</span>
        <span className="ml-auto font-mono text-muted-foreground">{ml(s.ml)}</span><span className="w-12 text-right font-mono font-semibold">{pct(s.share)}</span>
      </li>)}</ul>
    </div>
  </BizFrame>;
}

export function HourlyChart({ data, loading, error, isDark, onAudit, onRetry }: Common) {
  const rows = (data?.hours ?? []).map((h) => ({ ...h, hourLabel: `${String(h.hour).padStart(2, "0")}:00` }));
  const a = axis(isDark);
  return <BizFrame kicker="Jam · WIB" title="Aktivitas minum per jam & jeda rata-rata" loading={loading} error={error} onRetry={onRetry} empty={!rows.some((r) => r.count > 0)}
    actions={<ExportButton dataset="hours" rows={data?.hours ?? []} filename="hourly-activity.csv" onAudit={onAudit} title="aktivitas per jam" />}
    note="Batang = jumlah catatan minum. Garis = rata-rata jeda ke catatan berikutnya dalam hari yang sama, dimulai pada jam tersebut.">
    <ResponsiveContainer width="100%" height={260} debounce={0}><ComposedChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: -18 }}>
      <CartesianGrid strokeDasharray="3 3" stroke={a.grid} vertical={false} />
      <XAxis dataKey="hourLabel" tick={{ fontSize: 10, fill: a.tick }} stroke={a.tick} interval={2} />
      <YAxis yAxisId="c" tick={{ fontSize: 11, fill: a.tick }} stroke={a.tick} allowDecimals={false} />
      <YAxis yAxisId="g" orientation="right" tick={{ fontSize: 11, fill: a.tick }} stroke={a.tick} tickFormatter={(v: number) => `${v}j`} />
      <Tooltip content={<TipBox fmt={(n, v) => (n.startsWith("Jeda") ? hrs(v) : num(v))} />} isAnimationActive={false} cursor={{ fill: "rgba(7,137,160,0.06)" }} /><Legend wrapperStyle={{ fontSize: 12 }} />
      <Bar yAxisId="c" dataKey="count" name="Catatan minum" fill={OHIYA.teal} fillOpacity={0.8} radius={[3, 3, 0, 0]} isAnimationActive={false} />
      <Line yAxisId="g" dataKey="avgGapHours" name="Jeda rata-rata" stroke={OHIYA.coral} strokeWidth={2} dot={{ r: 2 }} connectNulls={false} isAnimationActive={false} />
    </ComposedChart></ResponsiveContainer>
  </BizFrame>;
}

export function DaypartPanel({ data, loading, error, onAudit, onRetry }: Common) {
  const rows = data?.dayparts ?? [];
  return <BizFrame kicker="Celah pencatatan" title="Hari tanpa catatan per bagian hari" loading={loading} error={error} onRetry={onRetry} empty={!rows.some((r) => r.recordingDays > 0)} height={200}
    actions={<ExportButton dataset="hours" rows={rows} filename="daypart-missing.csv" onAudit={onAudit} title="bagian hari" />}
    note="Persentase = hari-pengguna tercatat tanpa catatan pada rentang jam itu / seluruh hari-pengguna tercatat.">
    <div className="space-y-2.5">{rows.map((r) => <div key={r.label} className="group">
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className="font-semibold">{label(r.label)} <span className="font-mono font-normal text-muted-foreground">{r.hours}</span></span>
        <span className="font-mono font-bold text-[#b4553c] dark:text-[#e79a84]">{pct(r.emptyPercent)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full origin-left rounded-full bg-gradient-to-r from-[#e8a23a] to-[#d96b4f] transition-transform duration-500" style={{ transform: `scaleX(${(r.emptyPercent ?? 0) / 100})` }} /></div>
      <p className="mt-0.5 text-[10.5px] text-muted-foreground opacity-70 transition-opacity group-hover:opacity-100">{num(r.emptyDays)} dari {num(r.recordingDays)} hari kosong · {num(r.count)} catatan · jeda {hrs(r.avgGapHours)}</p>
    </div>)}</div>
  </BizFrame>;
}

const DIMS: { value: BusinessSegmentDimension; label: string }[] = (["gender", "ageRange", "city", "activity", "exercise"] as BusinessSegmentDimension[]).map((v) => ({ value: v, label: label(v) }));

export function SegmentsPanel({ data, loading, error, isDark, onAudit, onRetry }: Common) {
  const [dim, setDim] = useState<BusinessSegmentDimension>("gender");
  const rows = (data?.segments ?? []).filter((s) => s.dimension === dim).map((s) => ({ ...s, name: label(s.label) }));
  const a = axis(isDark);
  const o = data?.overall;
  return <BizFrame kicker="Segmen perilaku" title="Perilaku menurut profil" loading={loading} error={error} onRetry={onRetry} empty={(data?.segments ?? []).length === 0}
    actions={<ExportButton dataset="segments" rows={data?.segments ?? []} filename="behavior-segments.csv" onAudit={onAudit} title="segmen" />}
    note={o ? `Keseluruhan: ${num(o.users)} pengguna, ${num(o.recordingDays)} hari tercatat, rata-rata ${ml(o.avgDailyMl)}/hari, target ${pct(o.goalPercent)}. Rata-rata per hari-pengguna tercatat.` : undefined}>
    <div className="mb-3"><Seg value={dim} options={DIMS} onChange={(value) => setDim(value as BusinessSegmentDimension)} testId="tab-segment" /></div>
    <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
      <ResponsiveContainer width="100%" height={Math.max(160, rows.length * 34)} debounce={0}><BarChart data={rows} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={a.grid} horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11, fill: a.tick }} stroke={a.tick} tickFormatter={(v: number) => ml(v)} />
        <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: a.tick }} stroke={a.tick} width={96} />
        <Tooltip content={<TipBox fmt={(_, v) => ml(v)} />} isAnimationActive={false} cursor={false} />
        <Bar dataKey="avgDailyMl" name="Rata-rata harian" fill={OHIYA.teal} fillOpacity={0.8} radius={[0, 3, 3, 0]} isAnimationActive={false} activeBar={{ fillOpacity: 1 }} />
      </BarChart></ResponsiveContainer>
      <div className="overflow-x-auto"><table className="w-full text-xs">
        <thead><tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground"><th className="py-1 pr-2">Segmen</th><th className="text-right">Pengguna</th><th className="text-right">Hari</th><th className="text-right">Minum/hari</th><th className="text-right">Target</th><th className="text-right">Jeda</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.label} className="border-t border-border transition-colors hover:bg-secondary/50"><td className="py-1.5 pr-2 font-medium">{r.name}</td><td className="text-right font-mono">{num(r.users)}</td><td className="text-right font-mono">{num(r.recordingDays)}</td><td className="text-right font-mono">{num(r.avgDrinks)}</td><td className="text-right font-mono">{pct(r.goalPercent)}</td><td className="text-right font-mono">{hrs(r.avgGapHours)}</td></tr>)}</tbody>
      </table>{rows.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">Tidak ada data untuk dimensi ini.</p>}</div>
    </div>
  </BizFrame>;
}
