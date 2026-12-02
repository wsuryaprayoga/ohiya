import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useClerk, useUser } from "@clerk/react";
import { CSVLink } from "react-csv";
import {
  Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis, BarChart, Bar,
} from "recharts";
import {
  Activity, CalendarDays, Check, ChevronDown, Download, Droplets, Moon,
  Printer, RefreshCw, ShieldCheck, Sun, Users, Waves,
} from "lucide-react";
import {
  useGetAdminAccess, useGetAdminAnalyticsOverview, useGetAdminAnalyticsActivity,
  useGetAdminAnalyticsCohorts, useGetAdminAnalyticsPlatforms, useGetAdminDutaAnalytics,
  useLogAdminAnalyticsExport,
  getGetAdminAnalyticsOverviewQueryKey, getGetAdminAnalyticsActivityQueryKey,
  getGetAdminAnalyticsCohortsQueryKey, getGetAdminAnalyticsPlatformsQueryKey,
  getGetAdminDutaAnalyticsQueryKey,
  useGetAdminBusinessAnalytics, getGetAdminBusinessAnalyticsQueryKey,
} from "@workspace/api-client-react";
import type { AdminAnalyticsExportAuditDataset, GetAdminBusinessAnalyticsPeriod } from "@workspace/api-client-react";
import { BusinessSection } from "@/components/business/business-section";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const CHART_COLORS = { blue: "#0079F2", purple: "#795EFF", green: "#009118", red: "#A60808", pink: "#ec4899" };
const DATA_SOURCES = ["App DB"];
const INTERVAL_OPTIONS = [
  { label: "5 menit", ms: 5 * 60 * 1000 },
  { label: "15 menit", ms: 15 * 60 * 1000 },
  { label: "1 jam", ms: 60 * 60 * 1000 },
  { label: "24 jam", ms: 24 * 60 * 60 * 1000 },
];
const dateString = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};
const number = (value: number) => new Intl.NumberFormat("id-ID").format(value);
const percent = (value: number) => `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value)}%`;
const parseLocalDate = (value: string) => {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const formatDate = (value: string) => parseLocalDate(value).toLocaleDateString("id-ID", { day: "numeric", month: "short" });

function EmptyChart({ detail = "Data agregat belum tersedia." }: { detail?: string }) {
  return <div className="flex h-[280px] flex-col items-center justify-center gap-2 text-center text-muted-foreground">
    <div className="grid size-11 place-items-center rounded-2xl bg-secondary text-primary"><Activity className="size-5" /></div>
    <p className="text-sm font-semibold text-foreground">Belum ada data</p>
    <p className="max-w-xs text-sm">{detail}</p>
  </div>;
}

function ChartFrame({ title, dataset, rows, loading, error, isDark, onExport, children }: {
  title: string; dataset: AdminAnalyticsExportAuditDataset; rows: object[]; loading: boolean; error: boolean; isDark: boolean;
  onExport: (dataset: AdminAnalyticsExportAuditDataset) => void; children: ReactNode;
}) {
  return <Card className="shadcn-card min-w-0">
    <CardHeader className="flex-row items-center justify-between space-y-0 px-5 pb-2 pt-5">
      <CardTitle className="text-base">{title}</CardTitle>
      {!loading && !error && rows.length > 0 && <CSVLink data={rows} filename={`${dataset}-aggregate.csv`}
        onClick={() => onExport(dataset)} className="print:hidden flex size-[26px] items-center justify-center rounded-lg bg-secondary text-muted-foreground transition-colors hover:text-foreground"
        aria-label={`Ekspor ${title} sebagai CSV`} data-testid={`export-${dataset}-csv`}>
        <Download className="size-4" />
      </CSVLink>}
    </CardHeader>
    <CardContent className="px-5 pb-5 pt-2">
      {loading ? <Skeleton className="h-[280px] w-full rounded-xl" /> : error ? <EmptyChart detail="Data tidak dapat dimuat. Coba segarkan dashboard." /> : rows.length === 0 ? <EmptyChart /> : children}
    </CardContent>
  </Card>;
}

function Metric({ label, value, note, icon: Icon, loading, tone = "blue" }: {
  label: string; value: string; note: string; icon: typeof Users; loading: boolean; tone?: "blue" | "teal" | "gold";
}) {
  const color = tone === "teal" ? "text-emerald-700 dark:text-emerald-300" : tone === "gold" ? "text-amber-700 dark:text-amber-300" : "text-primary";
  return <Card className="shadcn-card">
    <CardContent className="p-5">
      <div className="mb-5 flex items-start justify-between gap-3">
        <p className="max-w-[15rem] text-[13px] font-medium leading-5 text-muted-foreground">{label}</p>
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl bg-secondary ${color}`}><Icon className="size-[17px]" /></span>
      </div>
      {loading ? <><Skeleton className="mb-2 h-8 w-28" /><Skeleton className="h-3 w-32" /></> : <>
        <p className={`font-display text-[30px] font-extrabold leading-none tracking-[-0.04em] ${color}`} data-testid={`metric-${label.toLowerCase().replaceAll(" ", "-")}`}>{value}</p>
        <p className="mt-2 text-xs text-muted-foreground">{note}</p>
      </>}
    </CardContent>
  </Card>;
}

export default function Dashboard() {
  const { signOut } = useClerk();
  const { user } = useUser();
  const initialStart = useMemo(() => dateString(new Date(Date.now() - 29 * 86400000)), []);
  const [from, setFrom] = useState(initialStart);
  const [to, setTo] = useState(dateString(new Date()));
  const params = useMemo(() => ({ from, to }), [from, to]);
  const access = useGetAdminAccess({
    query: {
      staleTime: 0,
      refetchOnMount: "always",
      refetchOnWindowFocus: true,
    },
  });
  const isAllowed = access.data?.authorized === true;
  const overview = useGetAdminAnalyticsOverview(params, { query: { enabled: isAllowed, queryKey: getGetAdminAnalyticsOverviewQueryKey(params) } });
  const activity = useGetAdminAnalyticsActivity(params, { query: { enabled: isAllowed, queryKey: getGetAdminAnalyticsActivityQueryKey(params) } });
  const cohorts = useGetAdminAnalyticsCohorts(params, { query: { enabled: isAllowed, queryKey: getGetAdminAnalyticsCohortsQueryKey(params) } });
  const platforms = useGetAdminAnalyticsPlatforms(params, { query: { enabled: isAllowed, queryKey: getGetAdminAnalyticsPlatformsQueryKey(params) } });
  const duta = useGetAdminDutaAnalytics(params, { query: { enabled: isAllowed, queryKey: getGetAdminDutaAnalyticsQueryKey(params) } });
  const [period, setPeriod] = useState<GetAdminBusinessAnalyticsPeriod>("day");
  const bizParams = useMemo(() => ({ from, to, period }), [from, to, period]);
  const business = useGetAdminBusinessAnalytics(bizParams, { query: { enabled: isAllowed, queryKey: getGetAdminBusinessAnalyticsQueryKey(bizParams) } });
  const exportAudit = useLogAdminAnalyticsExport();
  const [isDark, setIsDark] = useState(() => localStorage.getItem("ohiya-admin-theme") === "dark");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [intervalMs, setIntervalMs] = useState(5 * 60 * 1000);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const querySet = [overview, activity, cohorts, platforms, duta, business];
  const loading = querySet.some((q) => q.isLoading || q.isFetching);
  const failed = querySet.some((q) => q.isError);
  const accessFailed = access.isError;
  const updatedAt = Math.max(...querySet.map((q) => q.dataUpdatedAt || 0));
  const lastRefreshed = updatedAt ? new Date(updatedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : null;

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    localStorage.setItem("ohiya-admin-theme", isDark ? "dark" : "light");
  }, [isDark]);
  useEffect(() => {
    if (loading) {
      setIsSpinning(true);
      return undefined;
    }
    const timer = window.setTimeout(() => setIsSpinning(false), 600);
    return () => window.clearTimeout(timer);
  }, [loading]);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) setDropdownOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  useEffect(() => {
    if (!autoRefresh || !isAllowed) return;
    const timer = window.setInterval(() => { void Promise.all(querySet.map((q) => q.refetch())); }, Math.max(5 * 60 * 1000, intervalMs));
    return () => window.clearInterval(timer);
  }, [autoRefresh, intervalMs, isAllowed, from, to, period]);

  const handleRefresh = async () => {
    setIsSpinning(true);
    await Promise.all([access.refetch(), ...querySet.map((q) => q.refetch())]);
    window.setTimeout(() => setIsSpinning(false), 600);
  };
  const handleReturnToLogin = async () => {
    await signOut();
    window.location.assign(`${import.meta.env.BASE_URL}sign-in`);
  };
  const auditExport = (dataset: AdminAnalyticsExportAuditDataset) => exportAudit.mutate({ data: { dataset, from, to } });
  const auditExportAsync = async (dataset: AdminAnalyticsExportAuditDataset) => { await exportAudit.mutateAsync({ data: { dataset, from, to } }); };
  const gridColor = isDark ? "rgba(255,255,255,0.08)" : "#e7e9e8";
  const tickColor = isDark ? "#a1abb4" : "#748087";
  const activityRows = activity.data ?? [];
  const activityHasData = activityRows.some((row) => row.activeUsers > 0);
  const hydrationHasData = activityRows.some((row) => row.hydrationUsers > 0);
  const cohortRows = cohorts.data ?? [];
  const cohortChartRows = cohortRows.map((row) => ({
    ...row,
    activatedWithin7Days: row.activationEligibleUsers > 0 ? row.activatedWithin7Days : null,
    retainedDay7Users: row.day7EligibleUsers > 0 ? row.retainedDay7Users : null,
    retainedDay30Users: row.day30EligibleUsers > 0 ? row.retainedDay30Users : null,
  }));
  const cohortExportRows = cohortRows.map((row) => ({
    ...row,
    activatedWithin7Days: row.activationEligibleUsers > 0 ? row.activatedWithin7Days : "Belum matang",
    retainedDay7Users: row.day7EligibleUsers > 0 ? row.retainedDay7Users : "Unavailable",
    retainedDay30Users: row.day30EligibleUsers > 0 ? row.retainedDay30Users : "Unavailable",
  }));
  const platformRows = platforms.data ?? [];
  const dutaRows = duta.data?.monthly ?? [];

  if (access.isLoading) return <main className="min-h-[100dvh] bg-background p-6"><div className="mx-auto max-w-6xl space-y-4"><Skeleton className="h-12 w-64" /><Skeleton className="h-36 w-full" /><Skeleton className="h-80 w-full" /></div></main>;
  if (accessFailed) return <div className="flex min-h-[100dvh] items-center justify-center bg-background p-6"><div className="max-w-md rounded-2xl border border-border bg-card p-8 text-center"><ShieldCheck className="mx-auto mb-4 size-9 text-amber-600" /><h1 className="font-display text-2xl font-bold">Akses admin belum tersedia</h1><p className="mt-2 text-sm text-muted-foreground">Status otorisasi tidak dapat diverifikasi. Pastikan konfigurasi admin tersedia, lalu coba lagi.</p><button onClick={() => void access.refetch()} className="mt-5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Coba lagi</button></div></div>;
  if (access.data && !access.data.authorized) return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background p-6">
      <div className="max-w-md rounded-2xl border border-border bg-card p-8 text-center">
        <ShieldCheck className="mx-auto mb-4 size-9 text-amber-600" />
        <h1 className="font-display text-2xl font-bold">{access.data.configured ? "Akses ditolak" : "Admin belum dikonfigurasi"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{access.data.configured ? "Akun ini tidak memiliki izin untuk melihat analitik Ohiya." : "Konfigurasi admin belum tersedia. Periksa kembali setelah allowlist disiapkan."}</p>
        {access.data.configured && user?.primaryEmailAddress?.emailAddress && <p className="mt-3 text-xs text-muted-foreground">Email utama Clerk saat ini: <span className="font-semibold text-foreground">{user.primaryEmailAddress.emailAddress}</span></p>}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button onClick={() => void access.refetch()} disabled={access.isFetching} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">{access.isFetching ? "Memeriksa…" : "Periksa lagi"}</button>
          <button onClick={() => void handleReturnToLogin()} className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground hover:bg-secondary">Kembali ke login</button>
        </div>
      </div>
    </div>
  );

  return <div className="min-h-[100dvh] bg-background text-foreground">
    <div className="flex min-h-[100dvh]">
      <aside className="hidden w-[238px] shrink-0 flex-col bg-sidebar px-4 py-6 text-sidebar-foreground lg:flex print:hidden">
        <div className="flex items-center gap-3 px-2"><img src={`${import.meta.env.BASE_URL}ohiya-logo.png`} alt="Ohiya!" className="h-9 w-auto object-contain" /><span className="rounded-md border border-sidebar-border px-2 py-1 font-mono text-[9px] uppercase tracking-[.16em] text-slate-400">admin</span></div>
        <div className="mt-12 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-500">Workspace</div>
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-sidebar-accent px-3 py-3 text-sm font-semibold text-sidebar-accent-foreground"><Activity className="size-4 text-sidebar-primary" /> Analitik</div>
        <div className="mt-auto border-t border-sidebar-border px-3 pt-5"><div className="flex items-center gap-2 text-xs text-slate-400"><ShieldCheck className="size-4 text-sidebar-primary" /> Data agregat & privat</div><p className="mt-2 text-[11px] leading-5 text-slate-500">Hanya metrik pengguna yang memberikan persetujuan analitik.</p></div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-9 lg:py-8">
        <div className="mx-auto max-w-[1400px]">
          <header className="mb-6 flex flex-wrap items-start justify-between gap-5">
            <div className="pt-1">
              <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.17em] text-primary"><span className="size-1.5 rounded-full bg-primary" /> Ohiya / Admin</div>
              <h1 className="font-display text-[30px] font-extrabold tracking-[-.045em] sm:text-[36px]">Analitik aplikasi</h1>
              <p className="mt-1 text-sm text-muted-foreground">Ringkasan aktivitas dari data yang dibagikan secara sukarela.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>Sumber data</span>{DATA_SOURCES.map((source) => <span key={source} className="rounded-md bg-secondary px-2 py-1 font-bold text-secondary-foreground">{source}</span>)}
                {lastRefreshed && <span className="ml-1">• Diperbarui {lastRefreshed}</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1 print:hidden">
              <div className="relative" ref={dropdownRef}>
                <div className="flex h-[26px] items-center overflow-hidden rounded-[6px] border border-border bg-card text-xs">
                  <button onClick={() => void handleRefresh()} disabled={loading} className="flex h-full items-center gap-2 px-3 transition-colors hover:bg-secondary disabled:opacity-50" aria-label="Segarkan dashboard" data-testid="refresh-dashboard"><RefreshCw className={`size-3.5 ${isSpinning ? "animate-spin" : ""}`} /> Segarkan</button>
                  <span className="h-4 w-px bg-border" />
                  <button onClick={() => setDropdownOpen((open) => !open)} className="flex h-full items-center px-2 hover:bg-secondary" aria-label="Pengaturan auto-refresh" data-testid="toggle-refresh-options"><ChevronDown className="size-4" /></button>
                </div>
                {dropdownOpen && <div className="absolute right-0 top-11 z-30 w-56 rounded-xl border border-border bg-popover p-3 text-popover-foreground">
                  <button onClick={() => setAutoRefresh((on) => !on)} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-secondary" data-testid="toggle-auto-refresh"><span>Auto-refresh</span><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${autoRefresh ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>{autoRefresh ? "Aktif" : "Mati"}</span></button>
                  <p className="px-2 pt-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Interval minimum 5 menit</p>
                  {INTERVAL_OPTIONS.map((option) => <button key={option.ms} onClick={() => { setIntervalMs(option.ms); setDropdownOpen(false); }} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-sm hover:bg-secondary">{option.label}{intervalMs === option.ms && <Check className="size-4 text-primary" />}</button>)}
                </div>}
              </div>
              <button onClick={() => window.print()} disabled={loading} className="grid size-[26px] place-items-center rounded-[6px] border border-border bg-card text-muted-foreground hover:text-foreground disabled:opacity-50" aria-label="Ekspor PDF" data-testid="export-pdf"><Printer className="size-3.5" /></button>
              <button onClick={() => setIsDark((dark) => !dark)} className="grid size-[26px] place-items-center rounded-[6px] border border-border bg-card text-muted-foreground hover:text-foreground" aria-label="Ubah tema" data-testid="toggle-dark-mode">{isDark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}</button>
            </div>
          </header>

          <section className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4">
            <div className="mr-auto flex items-center gap-2 pb-1"><CalendarDays className="size-4 text-primary" /><span className="text-sm font-semibold">Rentang waktu</span></div>
            <label className="flex w-[170px] flex-col gap-1 text-[11px] font-semibold text-muted-foreground">Dari tanggal<input aria-label="Tanggal mulai" type="date" value={from} min={dateString(new Date(Date.now() - 179 * 86400000))} max={to} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground" data-testid="filter-date-from" /></label>
            <label className="flex w-[170px] flex-col gap-1 text-[11px] font-semibold text-muted-foreground">Sampai tanggal<input aria-label="Tanggal akhir" type="date" value={to} min={from} max={dateString(new Date())} onChange={(e) => setTo(e.target.value)} className="h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground" data-testid="filter-date-to" /></label>
            <div className="flex gap-1 pb-px">{[7, 30, 90].map((days) => <button key={days} onClick={() => { setFrom(dateString(new Date(Date.now() - (days - 1) * 86400000))); setTo(dateString(new Date())); }} className="h-9 rounded-lg px-3 text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground" data-testid={`preset-${days}-days`}>{days} hari</button>)}</div>
          </section>

          <p className="mb-4 rounded-xl border border-border bg-card px-4 py-3 text-xs leading-5 text-muted-foreground">
            Metrik perilaku dan aktivitas hanya mencakup pengguna yang menyetujui analitik. Jumlah pengguna terdaftar berasal dari semua akun Clerk; metrik Duta berasal dari keanggotaan program. “Persetujuan baru” bukan seluruh pendaftaran.
          </p>
          {failed && <div className="mb-4 flex items-center justify-between rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm" role="alert"><span>Beberapa data gagal dimuat. Metrik yang tersedia tetap ditampilkan.</span><button onClick={() => void handleRefresh()} className="font-bold text-primary">Coba lagi</button></div>}
          <section className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Metric label="Pengguna dengan izin aktif" value={overview.data ? number(overview.data.consentedUsers) : "—"} note="Total saat ini; bukan pendaftaran baru" icon={Users} loading={overview.isLoading || overview.isFetching} />
            <Metric label="Persetujuan baru" value={overview.data ? number(overview.data.newConsents) : "—"} note="Persetujuan analitik baru" icon={Check} loading={overview.isLoading || overview.isFetching} tone="teal" />
            <Metric label="Pengguna aktif" value={overview.data ? number(overview.data.activeUsers) : "—"} note="Pengguna berizin dengan aktivitas di rentang ini" icon={Activity} loading={overview.isLoading || overview.isFetching} />
            <Metric label="Tingkat aktivasi" value={overview.data ? (overview.data.activationEligibleUsers > 0 ? percent(overview.data.activationRatePercent) : "—") : "—"} note={overview.data ? (overview.data.activationEligibleUsers > 0 ? `${number(overview.data.activatedUsers)} dari ${number(overview.data.activationEligibleUsers)} pengguna matang` : "Menunggu kohort memiliki 7 hari data") : "Tidak ada data"} icon={Waves} loading={overview.isLoading || overview.isFetching} tone="teal" />
            <Metric label="Retensi hari ke-7" value={overview.data ? (overview.data.retentionDay7EligibleUsers > 0 ? percent(overview.data.retainedDay7Percent) : "—") : "—"} note={overview.data ? (overview.data.retentionDay7EligibleUsers > 0 ? `${number(overview.data.retentionDay7EligibleUsers)} pengguna matang; aktivitas hari 7–13` : "Belum ada pengguna yang memenuhi syarat") : "Tidak ada data"} icon={Droplets} loading={overview.isLoading || overview.isFetching} tone="gold" />
          </section>

          <BusinessSection data={business.data} loading={business.isLoading || business.isFetching} error={business.isError} isDark={isDark}
            period={period} onPeriod={setPeriod} onAudit={auditExportAsync} onRetry={() => void business.refetch()} />

          <section className="mb-3 flex items-end justify-between">
            <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-primary">Engagement</p><h2 className="mt-1 font-display text-xl font-extrabold tracking-tight">Aktivitas & hidrasi</h2></div>
            <p className="hidden text-xs text-muted-foreground sm:block">Agregat harian · tanpa detail individu</p>
          </section>
          <section className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <ChartFrame title="Pengguna aktif & ringkasan hidrasi" dataset="activity" rows={activityHasData ? activityRows : []} loading={activity.isLoading || activity.isFetching} error={activity.isError} isDark={isDark} onExport={auditExport}>
              <ResponsiveContainer width="100%" height={280} debounce={0}><LineChart data={activityRows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} /><XAxis dataKey="date" tickFormatter={formatDate} tick={{ fontSize: 11, fill: tickColor }} stroke={tickColor} minTickGap={28} /><YAxis tick={{ fontSize: 11, fill: tickColor }} stroke={tickColor} allowDecimals={false} />
                <Tooltip isAnimationActive={false} labelFormatter={(v) => formatDate(String(v))} /><Legend />
                <Line type="monotone" dataKey="activeUsers" name="Pengguna aktif" stroke={CHART_COLORS.blue} strokeWidth={2.5} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="hydrationUsers" name="Ringkasan hidrasi" stroke={CHART_COLORS.purple} strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </LineChart></ResponsiveContainer>
            </ChartFrame>
            <ChartFrame title="Pencapaian target harian" dataset="activity" rows={hydrationHasData ? activityRows.map(({ date, goalReachedPercent }) => ({ date, goalReachedPercent })) : []} loading={activity.isLoading || activity.isFetching} error={activity.isError} isDark={isDark} onExport={auditExport}>
              <ResponsiveContainer width="100%" height={280} debounce={0}><AreaChart data={activityRows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <defs><linearGradient id="goalFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={CHART_COLORS.green} stopOpacity={0.28} /><stop offset="100%" stopColor={CHART_COLORS.green} stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} /><XAxis dataKey="date" tickFormatter={formatDate} tick={{ fontSize: 11, fill: tickColor }} stroke={tickColor} minTickGap={28} /><YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: tickColor }} stroke={tickColor} />
                <Tooltip isAnimationActive={false} labelFormatter={(v) => formatDate(String(v))} formatter={(v) => [`${v}%`, "Mencapai target"]} />
                <Area type="monotone" dataKey="goalReachedPercent" name="Mencapai target" stroke={CHART_COLORS.green} strokeWidth={2.5} fill="url(#goalFill)" isAnimationActive={false} />
              </AreaChart></ResponsiveContainer>
            </ChartFrame>
          </section>

          <section className="mb-3"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-primary">Lifecycle</p><h2 className="mt-1 font-display text-xl font-extrabold tracking-tight">Kohort & distribusi</h2></section>
          <section className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <ChartFrame title="Kohort persetujuan bulanan" dataset="cohorts" rows={cohortExportRows} loading={cohorts.isLoading || cohorts.isFetching} error={cohorts.isError} isDark={isDark} onExport={auditExport}>
              <ResponsiveContainer width="100%" height={280} debounce={0}><LineChart data={cohortChartRows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} /><XAxis dataKey="cohortMonth" tick={{ fontSize: 11, fill: tickColor }} stroke={tickColor} /><YAxis tick={{ fontSize: 11, fill: tickColor }} stroke={tickColor} allowDecimals={false} /><Tooltip isAnimationActive={false} /><Legend />
                <Line type="linear" dataKey="consentedUsers" name="Setuju analitik" stroke={CHART_COLORS.blue} strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="linear" dataKey="activatedWithin7Days" name="Mulai mencatat ≤ 7 hari" stroke={CHART_COLORS.purple} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
                <Line type="linear" dataKey="retainedDay7Users" name="Retensi hari ke-7" stroke={CHART_COLORS.green} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
                <Line type="linear" dataKey="retainedDay30Users" name="Retensi hari ke-30" stroke={CHART_COLORS.pink} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
              </LineChart></ResponsiveContainer>
              <p className="mt-2 text-xs text-muted-foreground">Aktivasi hanya ditampilkan setelah jendela 7 hari lengkap; retensi hari ke-7 dan ke-30 hanya untuk kohort yang matang.</p>
            </ChartFrame>
            <ChartFrame title="Platform & versi aplikasi" dataset="platforms" rows={platformRows} loading={platforms.isLoading || platforms.isFetching} error={platforms.isError} isDark={isDark} onExport={auditExport}>
              <ResponsiveContainer width="100%" height={280} debounce={0}><BarChart data={platformRows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} /><XAxis dataKey="platform" tick={{ fontSize: 11, fill: tickColor }} stroke={tickColor} /><YAxis tick={{ fontSize: 11, fill: tickColor }} stroke={tickColor} allowDecimals={false} /><Tooltip isAnimationActive={false} cursor={false} /><Legend />
                <Bar dataKey="activeUsers" name="Pengguna aktif" fill={CHART_COLORS.blue} fillOpacity={0.85} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="hydrationDays" name="Hari dengan ringkasan hidrasi" fill={CHART_COLORS.purple} fillOpacity={0.8} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart></ResponsiveContainer>
              <div className="mt-2 flex flex-wrap gap-2">{platformRows.map((row) => <span key={`${row.platform}-${row.appVersion}`} className="rounded-md bg-secondary px-2 py-1 font-mono text-[10px] text-muted-foreground">{row.platform} · {row.appVersion}</span>)}</div>
            </ChartFrame>
          </section>

          <section className="mb-3 flex flex-wrap items-end justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-primary">Duta</p><h2 className="mt-1 font-display text-xl font-extrabold tracking-tight">Pertumbuhan jaringan</h2></div><span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">Simulasi · bukan pendapatan riil</span></section>
          <section className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_1fr]">
            <ChartFrame title="Tren rekrut, jaringan & periode simulasi" dataset="duta" rows={dutaRows.map(({ month, recruits, network, simulatedPeriods }) => ({ month, recruits, network, simulatedPeriods }))} loading={duta.isLoading || duta.isFetching} error={duta.isError} isDark={isDark} onExport={auditExport}>
              <ResponsiveContainer width="100%" height={280} debounce={0}><AreaChart data={dutaRows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <defs><linearGradient id="recruitFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={CHART_COLORS.blue} stopOpacity={0.3} /><stop offset="100%" stopColor={CHART_COLORS.blue} stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} /><XAxis dataKey="month" tick={{ fontSize: 11, fill: tickColor }} stroke={tickColor} /><YAxis tick={{ fontSize: 11, fill: tickColor }} stroke={tickColor} allowDecimals={false} /><Tooltip isAnimationActive={false} /><Legend />
                <Area type="monotone" dataKey="recruits" name="Rekrut" stroke={CHART_COLORS.blue} fill="url(#recruitFill)" strokeWidth={2} isAnimationActive={false} />
                <Line type="monotone" dataKey="network" name="Jaringan" stroke={CHART_COLORS.purple} strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="simulatedPeriods" name="Periode simulasi" stroke={CHART_COLORS.green} strokeWidth={2} dot={false} isAnimationActive={false} />
              </AreaChart></ResponsiveContainer>
            </ChartFrame>
            <Card className="shadcn-card">
              <CardHeader className="px-5 pb-2 pt-5"><CardTitle className="text-base">Ikhtisar Duta</CardTitle></CardHeader><CardContent className="space-y-3 px-5 pb-5">
                {duta.isLoading || duta.isFetching ? <><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></> : duta.isError ? <EmptyChart detail="Ringkasan Duta gagal dimuat." /> : !duta.data ? <EmptyChart /> : <>
                  {[["Anggota Duta (total)", duta.data.dutaMembers], ["Rekrutan langsung (periode)", duta.data.recruits], ["Jaringan tingkat dua (periode)", duta.data.network], ["Langganan aktif sekarang (simulasi)", duta.data.activeSubscriptions]].map(([label, value]) => <div key={label} className="flex items-center justify-between rounded-xl bg-secondary/70 px-4 py-3"><span className="text-sm text-muted-foreground">{label}</span><span className="font-mono text-sm font-bold">{number(Number(value))}</span></div>)}
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4"><div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-amber-800 dark:text-amber-300"><span className="size-1.5 rounded-full bg-amber-500" /> Komisi simulasi pada periode</div><p className="mt-2 font-display text-2xl font-extrabold">{new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(duta.data.simulatedCommissionIdr)}</p><p className="mt-1 text-xs text-muted-foreground">Bukan pendapatan aktual atau metrik finansial nyata.</p></div>
                </>}
              </CardContent>
            </Card>
          </section>
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-5 text-[11px] text-muted-foreground"><span className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /> Privasi dijaga: metrik hanya untuk data agregat yang disetujui.</span><span>Retensi analitik terbatas hingga {overview.data?.retentionDays ?? 180} hari.</span></footer>
        </div>
      </main>
    </div>
  </div>;
}
