import { useState } from "react";
import type { ReactNode } from "react";
import { AlertTriangle, Download, Inbox, Loader2 } from "lucide-react";
import type { AdminAnalyticsExportAuditDataset } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export const OHIYA = {
  teal: "#0789a0", deep: "#19283d", amber: "#e8a23a", coral: "#d96b4f", mint: "#3fa98c", sky: "#7cc4d6", slate: "#8592a3",
};
export const DRINK_COLORS: Record<string, string> = { water: "#0789a0", coffee: "#9a5b3c", tea: "#3fa98c", milk: "#c9b98f", soda: "#d96b4f" };
export const LABELS: Record<string, string> = {
  water: "Air putih", coffee: "Kopi", tea: "Teh", milk: "Susu", soda: "Soda",
  male: "Laki-laki", female: "Perempuan", unknown: "Tidak diketahui",
  low: "Rendah", medium: "Sedang", high: "Tinggi",
  never: "Tidak pernah", occasional: "Kadang-kadang", regular: "Rutin",
  morning: "Pagi", afternoon: "Siang", evening: "Sore", night: "Malam",
  gender: "Jenis kelamin", ageRange: "Rentang usia", city: "Kota", activity: "Aktivitas", exercise: "Olahraga",
  day: "Harian", week: "Mingguan", month: "Bulanan",
};
export const label = (v: string) => LABELS[v] ?? LABELS[v.toLowerCase()] ?? v;

const nf = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
export const num = (v: number | null | undefined) => (v == null ? "—" : nf.format(v));
export const pct = (v: number | null | undefined) => (v == null ? "—" : `${nf.format(v)}%`);
export const ml = (v: number | null | undefined) => (v == null ? "—" : v >= 1000 ? `${nf.format(v / 1000)} L` : `${nf.format(Math.round(v))} ml`);
export const hrs = (v: number | null | undefined) => (v == null ? "—" : `${nf.format(v)} jam`);
export const idr = (v: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(v);
export const UNAVAILABLE = "Belum tersedia";

export type ExportFn = (dataset: AdminAnalyticsExportAuditDataset) => Promise<void>;

function toCsv(input: object[]) {
  const rows = input as Record<string, unknown>[];
  const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const esc = (v: unknown) => {
    const raw = v == null ? "" : String(v);
    // Profile/city labels are untrusted text, not spreadsheet formulas.
    const s = typeof v === "string" && /^[\s]*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n");
}

export function ExportButton({ dataset, rows, filename, onAudit, title }: {
  dataset: AdminAnalyticsExportAuditDataset; rows: object[]; filename: string; onAudit: ExportFn; title: string;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async () => {
    setBusy(true); setFailed(false);
    try {
      await onAudit(dataset);
      const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = filename; a.click();
      URL.revokeObjectURL(url);
    } catch {
      setFailed(true);
    } finally { setBusy(false); }
  };
  return <button onClick={() => void run()} disabled={busy} title={failed ? "Audit ekspor gagal; unduhan dibatalkan" : `Ekspor ${title} (CSV)`}
    aria-label={`Ekspor ${title} sebagai CSV`} data-testid={`export-${dataset}-${filename.replace(/\W+/g, "-")}`}
    className={`print:hidden flex h-[26px] items-center gap-1.5 rounded-lg px-2 text-[11px] font-semibold transition-all active:scale-95 disabled:opacity-60 ${failed ? "bg-destructive/10 text-destructive" : "bg-secondary text-muted-foreground hover:text-foreground"}`}>
    {busy ? <Loader2 className="size-3.5 animate-spin" /> : failed ? <AlertTriangle className="size-3.5" /> : <Download className="size-3.5" />}
    <span className="hidden sm:inline">{failed ? "Gagal" : "CSV"}</span>
  </button>;
}

export function StateBox({ kind, detail, onRetry, height = 260 }: { kind: "empty" | "error"; detail: string; onRetry?: () => void; height?: number }) {
  const Icon = kind === "error" ? AlertTriangle : Inbox;
  return <div style={{ height }} className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-secondary/30 px-6 text-center">
    <span className={`grid size-10 place-items-center rounded-xl ${kind === "error" ? "bg-destructive/10 text-destructive" : "bg-secondary text-primary"}`}><Icon className="size-[18px]" /></span>
    <p className="text-sm font-semibold">{kind === "error" ? "Gagal memuat" : "Belum ada data nyata"}</p>
    <p className="max-w-xs text-xs leading-5 text-muted-foreground">{detail}</p>
    {onRetry && <button onClick={onRetry} className="mt-1 text-xs font-bold text-primary hover:underline" data-testid="button-retry-business">Coba lagi</button>}
  </div>;
}

export function BizFrame({ title, kicker, note, actions, loading, error, empty, emptyDetail, onRetry, className = "", height = 260, children }: {
  title: string; kicker?: string; note?: ReactNode; actions?: ReactNode; loading: boolean; error: boolean; empty: boolean;
  emptyDetail?: string; onRetry?: () => void; className?: string; height?: number; children: ReactNode;
}) {
  return <Card className={`shadcn-card min-w-0 transition-colors hover:border-primary/30 ${className}`}>
    <CardHeader className="flex-row items-start justify-between gap-3 space-y-0 px-5 pb-2 pt-4">
      <div className="min-w-0">
        {kicker && <p className="font-mono text-[10px] uppercase tracking-[.14em] text-primary">{kicker}</p>}
        <CardTitle className="text-base">{title}</CardTitle>
      </div>
      {!loading && !error && !empty && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </CardHeader>
    <CardContent className="px-5 pb-4 pt-1">
      {loading ? <Skeleton style={{ height }} className="w-full rounded-xl" />
        : error ? <StateBox kind="error" detail="Data bisnis tidak dapat dimuat. Segarkan untuk mencoba lagi." onRetry={onRetry} height={height} />
        : empty ? <StateBox kind="empty" detail={emptyDetail ?? "Belum ada ringkasan perilaku pada rentang ini. Data historis tidak diisi mundur."} height={height} />
        : children}
      {note && !loading && <p className="mt-2 text-[11px] leading-4 text-muted-foreground">{note}</p>}
    </CardContent>
  </Card>;
}

export function TipBox({ active, payload, label: l, fmt }: { active?: boolean; payload?: { name?: string; value?: number | string | null; color?: string }[]; label?: string | number; fmt?: (name: string, v: number | null) => string }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-lg border border-[#d9e1e3] bg-[#fffefa] px-3 py-2 text-[13px] text-[#19283d] shadow-sm">
    {l != null && <p className="mb-1 font-semibold">{l}</p>}
    {payload.map((p, i) => <div key={i} className="flex items-center gap-2"><span className="size-2 rounded-sm" style={{ background: p.color }} /><span className="text-[#667586]">{p.name}</span><span className="ml-auto pl-3 font-mono font-semibold">{fmt ? fmt(String(p.name), p.value == null ? null : Number(p.value)) : typeof p.value === "number" ? num(p.value) : p.value ?? "—"}</span></div>)}
  </div>;
}

export function Seg<T extends string>({ value, options, onChange, testId }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; testId: string }) {
  return <div className="flex rounded-lg bg-secondary p-0.5 text-[11px] font-semibold" role="tablist">
    {options.map((o) => <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)} data-testid={`${testId}-${o.value}`}
      className={`rounded-md px-2 py-1 transition-all ${value === o.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{o.label}</button>)}
  </div>;
}
