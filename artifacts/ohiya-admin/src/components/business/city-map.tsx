import { useMemo, useState } from "react";
import { MapPin } from "lucide-react";
import type { AdminBusinessAnalytics, BusinessCity } from "@workspace/api-client-react";
import { BizFrame, ExportButton, OHIYA, UNAVAILABLE, ml, num, pct } from "./shared";
import type { ExportFn } from "./shared";

type Metric = "activeUsers" | "users" | "dutaUsers" | "simulatedPremiumUsers";
const METRICS: { value: Metric; label: string }[] = [
  { value: "activeUsers", label: "Aktif" }, { value: "users", label: "Pencatat" }, { value: "dutaUsers", label: "Duta" }, { value: "simulatedPremiumUsers", label: "Premium sim." },
];
const W = 640; const H = 300; const PAD = 28;

export function CityMap({ data, loading, error, onAudit, onRetry }: { data?: AdminBusinessAnalytics; loading: boolean; error: boolean; onAudit: ExportFn; onRetry: () => void }) {
  const [metric, setMetric] = useState<Metric>("activeUsers");
  const [selected, setSelected] = useState<string | null>(null);
  const cities = useMemo(() => [...(data?.cities ?? [])].sort((a, b) => b[metric] - a[metric]), [data, metric]);
  const mapped = cities.filter((c): c is BusinessCity & { latitude: number; longitude: number } => c.latitude != null && c.longitude != null);
  const unmapped = cities.filter((c) => c.latitude == null || c.longitude == null);
  const proj = useMemo(() => {
    if (!mapped.length) return null;
    const lons = mapped.map((c) => c.longitude); const lats = mapped.map((c) => c.latitude);
    let minX = Math.min(...lons), maxX = Math.max(...lons), minY = Math.min(...lats), maxY = Math.max(...lats);
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const spanX = Math.max(maxX - minX, 2), spanY = Math.max(maxY - minY, 1);
    minX = cx - spanX / 2; maxX = cx + spanX / 2; minY = cy - spanY / 2; maxY = cy + spanY / 2;
    const k = Math.min((W - PAD * 2) / (maxX - minX), (H - PAD * 2) / (maxY - minY));
    const ox = (W - (maxX - minX) * k) / 2, oy = (H - (maxY - minY) * k) / 2;
    return (lon: number, lat: number) => [ox + (lon - minX) * k, oy + (maxY - lat) * k] as const;
  }, [mapped]);
  const max = Math.max(1, ...cities.map((c) => c[metric]));
  const sel = cities.find((c) => c.city === selected) ?? null;
  return <BizFrame kicker="Geografi · centroid kota/kabupaten" title="Metrik bisnis per kota" loading={loading} error={error} onRetry={onRetry} empty={cities.length === 0} height={300}
    emptyDetail="Belum ada pengguna analitik dengan kota yang diketahui."
    actions={<ExportButton dataset="cities" rows={cities.map(({ latitude, longitude, ...r }) => ({ ...r, latitude: latitude ?? "", longitude: longitude ?? "", premiumUsers: r.premiumUsers ?? "unavailable", revenueIdr: r.revenueIdr ?? "unavailable", commissionIdr: r.commissionIdr ?? "unavailable" }))} filename="city-business.csv" onAudit={onAudit} title="metrik kota" />}
    note={<>Titik = centroid kotamadya, bukan lokasi perangkat. Proyeksi equirektangular tanpa peta dasar. Hanya subset analitik dengan kota diketahui; {num(data?.coverage.missingCityUsers)} pengguna tanpa kota tidak dipetakan. Bukan distribusi seluruh pengguna terdaftar.</>}>
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <div className="flex rounded-lg bg-secondary p-0.5 text-[11px] font-semibold">{METRICS.map((m) => <button key={m.value} onClick={() => setMetric(m.value)} data-testid={`tab-city-metric-${m.value}`} className={`rounded-md px-2 py-1 transition-all ${metric === m.value ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{m.label}</button>)}</div>
      {sel && <button onClick={() => setSelected(null)} className="text-[11px] font-semibold text-primary hover:underline" data-testid="button-clear-city">Hapus pilihan {sel.city}</button>}
    </div>
    <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
      <div className="relative overflow-hidden rounded-xl border border-border bg-[linear-gradient(180deg,hsl(var(--secondary)/.5),transparent)]">
        {proj ? <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Sebaran centroid kota">
          {[0.25, 0.5, 0.75].map((f) => <g key={f}><line x1={W * f} x2={W * f} y1={0} y2={H} stroke="currentColor" className="text-border" strokeDasharray="2 4" /><line y1={H * f} y2={H * f} x1={0} x2={W} stroke="currentColor" className="text-border" strokeDasharray="2 4" /></g>)}
          {mapped.map((c) => {
            const [x, y] = proj(c.longitude, c.latitude); const r = 5 + Math.sqrt(c[metric] / max) * 22; const on = selected === c.city;
            return <g key={c.city} onClick={() => setSelected(on ? null : c.city)} className="cursor-pointer" data-testid={`map-city-${c.city}`}>
              <circle cx={x} cy={y} r={r} fill={on ? OHIYA.amber : OHIYA.teal} fillOpacity={selected && !on ? 0.15 : 0.35} stroke={on ? OHIYA.amber : OHIYA.teal} strokeWidth={on ? 2 : 1} className="transition-all" />
              <circle cx={x} cy={y} r={2} fill={on ? OHIYA.amber : OHIYA.deep} />
              {(on || r > 14) && <text x={x} y={y - r - 4} textAnchor="middle" fontSize={11} fontWeight={600} className="fill-foreground">{c.city}</text>}
              <title>{`${c.city}: ${num(c[metric])}`}</title>
            </g>;
          })}
        </svg> : <div className="grid h-[220px] place-items-center text-xs text-muted-foreground">Tidak ada centroid yang diketahui untuk dipetakan.</div>}
        {unmapped.length > 0 && <div className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground"><MapPin className="mr-1 inline size-3" />Tidak dipetakan (centroid tidak diketahui): {unmapped.map((c) => c.city).join(", ")}</div>}
      </div>
      <div className="max-h-[340px] overflow-auto">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-card"><tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground"><th className="py-1">Kota</th><th className="text-right">Aktif</th><th className="text-right">Duta</th><th className="text-right">Prem. sim.</th><th className="text-right">ml/hari</th><th className="text-right">Target</th></tr></thead>
          <tbody>{cities.map((c) => <tr key={c.city} onClick={() => setSelected(selected === c.city ? null : c.city)} data-testid={`row-city-${c.city}`}
            className={`cursor-pointer border-t border-border transition-colors ${selected === c.city ? "bg-amber-500/10" : "hover:bg-secondary/50"}`}>
            <td className="py-1.5 font-medium">{c.city}{c.latitude == null && <span className="ml-1 text-[9px] text-muted-foreground">(tanpa titik)</span>}</td>
            <td className="text-right font-mono">{num(c.activeUsers)}</td><td className="text-right font-mono">{num(c.dutaUsers)}</td><td className="text-right font-mono text-amber-700 dark:text-amber-300">{num(c.simulatedPremiumUsers)}</td>
            <td className="text-right font-mono">{ml(c.avgDailyMl)}</td><td className="text-right font-mono">{pct(c.goalPercent)}</td>
          </tr>)}</tbody>
        </table>
        {sel && <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs" data-testid="panel-city-detail">
          <p className="col-span-2 font-display text-sm font-extrabold">{sel.city}</p>
          <span className="text-muted-foreground">Pencatat / hari</span><span className="text-right font-mono">{num(sel.users)} / {num(sel.recordingDays)}</span>
          <span className="text-muted-foreground">Minum per hari</span><span className="text-right font-mono">{num(sel.avgDrinks)}</span>
          <span className="text-muted-foreground">Jeda rata-rata</span><span className="text-right font-mono">{sel.avgGapHours == null ? "—" : `${num(sel.avgGapHours)} jam`}</span>
          <span className="text-muted-foreground">Premium riil</span><span className="text-right font-mono">{sel.premiumUsers == null ? UNAVAILABLE : num(sel.premiumUsers)}</span>
          <span className="text-muted-foreground">Pendapatan riil</span><span className="text-right font-mono">{sel.revenueIdr == null ? UNAVAILABLE : num(sel.revenueIdr)}</span>
          <span className="text-muted-foreground">Komisi riil</span><span className="text-right font-mono">{sel.commissionIdr == null ? UNAVAILABLE : num(sel.commissionIdr)}</span>
        </div>}
      </div>
    </div>
  </BizFrame>;
}
