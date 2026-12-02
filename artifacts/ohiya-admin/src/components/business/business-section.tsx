import type { AdminBusinessAnalytics, GetAdminBusinessAnalyticsPeriod } from "@workspace/api-client-react";
import { BusinessKpis } from "./business-kpis";
import { ActivityChart, DaypartPanel, DrinkDonut, HourlyChart, HydrationChart, SegmentsPanel } from "./behavior-charts";
import { CityMap } from "./city-map";
import { Seg, StateBox, num } from "./shared";
import type { ExportFn } from "./shared";

export function BusinessSection({ data, loading, error, isDark, period, onPeriod, onAudit, onRetry }: {
  data?: AdminBusinessAnalytics; loading: boolean; error: boolean; isDark: boolean; period: GetAdminBusinessAnalyticsPeriod;
  onPeriod: (p: GetAdminBusinessAnalyticsPeriod) => void; onAudit: ExportFn; onRetry: () => void;
}) {
  const common = { data, loading, error, isDark, onAudit, onRetry };
  const c = data?.coverage;
  return <>
    <section className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-primary">Bisnis & perilaku</p><h2 className="mt-1 font-display text-xl font-extrabold tracking-tight">Pengguna, uang, dan kebiasaan minum</h2></div>
      <div className="flex items-center gap-2 print:hidden"><span className="text-[11px] text-muted-foreground">Granularitas</span>
        <Seg value={period} onChange={onPeriod} testId="tab-period" options={[{ value: "day", label: "Hari" }, { value: "week", label: "Minggu" }, { value: "month", label: "Bulan" }]} /></div>
    </section>
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-border bg-card px-4 py-2.5 text-[11px] text-muted-foreground" data-testid="text-business-coverage">
      <span>Zona waktu <b className="font-mono text-foreground">{data?.timezone ?? "Asia/Jakarta"} (WIB)</b></span>
      <span>Sampel <b className="text-foreground">{num(c?.summaryUsers)}</b> pengguna · <b className="text-foreground">{num(c?.summaryDays)}</b> hari-pengguna</span>
      <span>Data tersedia {c?.firstDate ? <b className="text-foreground">{c.firstDate} s.d. {c.lastDate}</b> : "belum ada"}</span>
      <span>Tidak ada pengisian mundur data historis</span>
    </div>
    {error && !data ? <div className="mb-5"><StateBox kind="error" detail="Analitik bisnis gagal dimuat. Panel lain tetap tersedia." onRetry={onRetry} height={180} /></div> : <>
      <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-2 text-[11px] text-amber-900 dark:text-amber-200">
        Pendapatan, premium, dan komisi riil <b>Belum tersedia</b>: belum ada sumber pembayaran. Angka berlabel simulasi berasal dari program Duta simulasi dan bukan uang nyata.
      </div>
      <div className="mb-4"><BusinessKpis data={data} loading={loading} onAudit={onAudit} /></div>
      <section className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-2"><ActivityChart {...common} /><HydrationChart {...common} /></section>
      <section className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]"><HourlyChart {...common} /><DaypartPanel {...common} /></section>
      <section className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.6fr]"><DrinkDonut {...common} /><SegmentsPanel {...common} /></section>
      <section className="mb-5"><CityMap data={data} loading={loading} error={error} onAudit={onAudit} onRetry={onRetry} /></section>
    </>}
  </>;
}
