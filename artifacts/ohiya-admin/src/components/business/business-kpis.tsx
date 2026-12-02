import type { AdminBusinessAnalytics } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { ExportButton, UNAVAILABLE, idr, num, pct } from "./shared";
import type { ExportFn } from "./shared";

function Tile({ label, value, note, tone = "teal", muted, testId }: { label: string; value: string; note: string; tone?: "teal" | "amber" | "ink"; muted?: boolean; testId: string }) {
  const color = muted ? "text-muted-foreground" : tone === "amber" ? "text-amber-700 dark:text-amber-300" : tone === "ink" ? "text-foreground" : "text-primary";
  return <div className="group min-w-0 bg-card px-4 py-3 transition-colors hover:bg-secondary/40">
    <p className="truncate text-[11px] font-medium text-muted-foreground">{label}</p>
    <p className={`mt-1 font-display ${muted ? "text-base font-bold" : "text-[22px] font-extrabold"} leading-tight tracking-[-.03em] ${color}`} data-testid={testId}>{value}</p>
    <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground group-hover:whitespace-normal" title={note}>{note}</p>
  </div>;
}

export function BusinessKpis({ data, loading, onAudit }: { data?: AdminBusinessAnalytics; loading: boolean; onAudit: ExportFn }) {
  if (loading || !data) return <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-4 xl:grid-cols-6">{Array.from({ length: 12 }).map((_, i) => <div key={i} className="bg-card p-4"><Skeleton className="mb-2 h-3 w-20" /><Skeleton className="h-6 w-16" /></div>)}</div>;
  const d = data;
  const exportRow = [{
    from: d.from, to: d.to, timezone: d.timezone, totalUsers: d.totalUsers ?? "unavailable", userCountSource: d.userCountSource,
    analyticsUsers: d.analyticsUsers, dau: d.dau, mau: d.mau, premiumUsers: d.premiumUsers ?? "unavailable", revenueIdr: d.revenueIdr ?? "unavailable",
    commissionIdr: d.commissionIdr ?? "unavailable", financialStatus: d.financialStatus, newDuta: d.newDuta, referredDuta: d.referredDuta,
    acquisitionPercent: d.acquisitionPercent ?? "", simulatedPremiumUsers: d.simulatedPremiumUsers, simulatedRevenueIdr: d.simulatedRevenueIdr,
    simulatedCommissionIdr: d.simulatedCommissionIdr, summaryUsers: d.coverage.summaryUsers, summaryDays: d.coverage.summaryDays,
  }];
  return <div>
    <div className="mb-2 flex items-center justify-between">
      <p className="text-[11px] text-muted-foreground">Status per <span className="font-semibold text-foreground">{d.to}</span> ({d.timezone})</p>
      <ExportButton dataset="business" rows={exportRow} filename="business-summary.csv" onAudit={onAudit} title="ringkasan bisnis" />
    </div>
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-4 xl:grid-cols-6">
      <Tile label="Pengguna terdaftar" value={d.totalUsers == null ? UNAVAILABLE : num(d.totalUsers)} muted={d.totalUsers == null} tone="ink" note={d.userCountSource === "clerk" ? "Sumber: Clerk, semua akun" : "Clerk tidak dapat dihubungi"} testId="kpi-total-users" />
      <Tile label="Akun analitik berizin" value={num(d.analyticsUsers)} note="Dasar DAU/MAU" testId="kpi-analytics-users" />
      <Tile label="DAU" value={num(d.dau)} note={`Aktif pada ${d.to}`} testId="kpi-dau" />
      <Tile label="MAU bergulir" value={num(d.mau)} note={`30 hari s.d. ${d.to}`} testId="kpi-mau" />
      <Tile label="Rasio DAU/MAU" value={d.mau > 0 ? pct((d.dau / d.mau) * 100) : "—"} note="Kelekatan harian" tone="ink" testId="kpi-stickiness" />
      <Tile label="Rasio referal Duta" value={d.acquisitionPercent == null ? "—" : pct(d.acquisitionPercent)} note={`${num(d.referredDuta)} dari ${num(d.newDuta)} Duta baru lewat referal`} tone="amber" testId="kpi-referral-ratio" />
      <Tile label="Pengguna premium" value={d.premiumUsers == null ? UNAVAILABLE : num(d.premiumUsers)} muted={d.premiumUsers == null} note="Sumber pembayaran belum ada" testId="kpi-premium" />
      <Tile label="Pendapatan" value={d.revenueIdr == null ? UNAVAILABLE : idr(d.revenueIdr)} muted={d.revenueIdr == null} note="Tidak ada transaksi riil" testId="kpi-revenue" />
      <Tile label="Total komisi Duta" value={d.commissionIdr == null ? UNAVAILABLE : idr(d.commissionIdr)} muted={d.commissionIdr == null} note="Sumber komisi terverifikasi belum ada" testId="kpi-commission" />
      <Tile label="Premium (simulasi)" value={num(d.simulatedPremiumUsers)} tone="amber" note="Simulasi Duta, bukan pelanggan" testId="kpi-sim-premium" />
      <Tile label="Pendapatan (simulasi)" value={idr(d.simulatedRevenueIdr)} tone="amber" note="Simulasi, bukan uang masuk" testId="kpi-sim-revenue" />
      <Tile label="Komisi (simulasi)" value={idr(d.simulatedCommissionIdr)} tone="amber" note="Simulasi, bukan kewajiban" testId="kpi-sim-commission" />
    </div>
  </div>;
}
