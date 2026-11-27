export const MONTHLY_FEE_IDR = 30_000;

export function directCommission(period: number): number {
  return period === 1 ? 10_000 : period >= 2 && period <= 12 && Number.isInteger(period) ? 5_000 : 0;
}

export function networkCommission(period: number): number {
  return Number.isInteger(period) && period >= 1 && period <= 6 ? 2_000 : 0;
}

export function jakartaDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

export function validActivityDate(value: string | null, now: Date): boolean {
  return value === null || (
    /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
    && value <= jakartaDate(now)
  );
}

/** Today and the preceding six calendar days; no water volumes leave the device. */
export function isActiveLogger(lastDate: string | null, now: Date): boolean {
  if (!lastDate || !validActivityDate(lastDate, now)) return false;
  const today = new Date(`${jakartaDate(now)}T00:00:00Z`);
  today.setUTCDate(today.getUTCDate() - 6);
  return lastDate >= today.toISOString().slice(0, 10);
}

/** Calendar month, clamped to month-end (Jan 31 -> Feb 28/29), preserving time. */
export function nextSubscriptionEnd(start: Date): Date {
  const end = new Date(start);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return end;
}

export function monthSeries(months: number, now: Date, recruits: Date[], network: Date[]) {
  const current = jakartaDate(now).slice(0, 7);
  const anchor = new Date(`${current}-01T00:00:00Z`);
  return Array.from({ length: months }, (_, index) => {
    const d = new Date(anchor);
    d.setUTCMonth(d.getUTCMonth() - (months - 1 - index));
    const month = d.toISOString().slice(0, 7);
    return {
      month,
      recruits: recruits.filter((joined) => jakartaDate(joined).slice(0, 7) === month).length,
      network: network.filter((joined) => jakartaDate(joined).slice(0, 7) === month).length,
    };
  });
}
