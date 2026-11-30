/** Simulation-only Duta finance. Never moves money. Structural mirror of DutaFinance. */
export interface FinCommission { id: string; amountIdr: number; earnedAt: string; level: 1 | 2; source: string; period: number }
export interface FinWithdrawal { id: string; amountIdr: number; requestedAt: string; updatedAt: string; bank: string; accountLast4: string; status: 'processing' | 'succeeded' | 'failed' }
export interface Finance { simulation: true; totalIdr: number; availableIdr: number; reservedIdr: number; withdrawnIdr: number; commissions: FinCommission[]; withdrawals: FinWithdrawal[] }
export interface FinInput { action: 'request' | 'succeed' | 'fail'; simulationAcknowledged: true; requestId?: string; withdrawalId?: string; amountIdr?: number; bank?: string; accountLast4?: string }

export const MIN_WITHDRAW_IDR = 1000;
/** Example banks only. Users choose one and type a sample 4 digit tail, never a full account. */
export const EXAMPLE_BANKS = ['Bank Contoh A', 'Bank Contoh B', 'Dompet Contoh'];
export const maskAccount = (last4: string) => `•••• ${last4}`;

export function reconcile(f: Omit<Finance, 'totalIdr' | 'availableIdr' | 'reservedIdr' | 'withdrawnIdr'>): Finance {
  const totalIdr = f.commissions.reduce((s, c) => s + c.amountIdr, 0);
  const reservedIdr = f.withdrawals.filter((w) => w.status === 'processing').reduce((s, w) => s + w.amountIdr, 0);
  const withdrawnIdr = f.withdrawals.filter((w) => w.status === 'succeeded').reduce((s, w) => s + w.amountIdr, 0);
  return { ...f, simulation: true, totalIdr, reservedIdr, withdrawnIdr, availableIdr: Math.max(0, totalIdr - reservedIdr - withdrawnIdr) };
}

/**
 * Commission rules: Level 1 Rp10.000 for a recruit's first subscribed period, Rp5.000 for periods 2-12;
 * Level 2 Rp2.000 for periods 1-6. Demo ledger: L1 Rp20.000 (10k+5k+5k) + L2 Rp2.000 = Rp22.000,
 * matching the demo Duta dashboard breakdown.
 */
export const COMMISSION_RULES = { l1First: 10000, l1Later: 5000, l1MaxPeriod: 12, l2: 2000, l2MaxPeriod: 6 } as const;
export function commissionFor(level: 1 | 2, period: number) {
  if (level === 1) return period === 1 ? COMMISSION_RULES.l1First : period <= COMMISSION_RULES.l1MaxPeriod ? COMMISSION_RULES.l1Later : 0;
  return period >= 1 && period <= COMMISSION_RULES.l2MaxPeriod ? COMMISSION_RULES.l2 : 0;
}

export function createDemoFinance(now = Date.now()): Finance {
  const day = 86400000;
  const iso = (d: number) => new Date(now - d * day).toISOString();
  const rows: { source: string; level: 1 | 2; period: number; daysAgo: number }[] = [
    { source: 'Rekrut langsung: Andi (contoh)', level: 1, period: 1, daysAgo: 58 },
    { source: 'Rekrut langsung: Andi (contoh)', level: 1, period: 2, daysAgo: 28 },
    { source: 'Rekrut langsung: Andi (contoh)', level: 1, period: 3, daysAgo: 1 },
    { source: 'Jaringan level 2: Wulan, rekrut Andi (contoh)', level: 2, period: 1, daysAgo: 21 },
  ];
  const commissions: FinCommission[] = rows.map((r, i) => ({
    id: `demo-k-${i}`, amountIdr: commissionFor(r.level, r.period), earnedAt: iso(r.daysAgo), level: r.level, source: r.source, period: r.period,
  })).sort((a, b) => b.earnedAt.localeCompare(a.earnedAt));
  const withdrawals: FinWithdrawal[] = [
    { id: 'demo-w1', amountIdr: 5000, requestedAt: iso(20), updatedAt: iso(19), bank: 'Bank Contoh A', accountLast4: '1234', status: 'succeeded' },
    { id: 'demo-w2', amountIdr: 3000, requestedAt: iso(11), updatedAt: iso(11), bank: 'Dompet Contoh', accountLast4: '0000', status: 'failed' },
  ];
  return reconcile({ simulation: true, commissions, withdrawals });
}

export function validateWithdrawal(amount: number, available: number, bank: string, last4: string): string | null {
  if (available < MIN_WITHDRAW_IDR) return 'Saldo simulasi belum cukup untuk ditarik.';
  if (!Number.isInteger(amount) || amount < MIN_WITHDRAW_IDR) return 'Minimal penarikan Rp1.000.';
  if (amount > available) return 'Nominal melebihi saldo tersedia.';
  if (bank.trim().length < 2) return 'Pilih bank contoh.';
  if (!/^\d{4}$/.test(last4)) return 'Isi 4 digit contoh.';
  return null;
}

export function demoFinanceReduce(f: Finance, input: FinInput, now = Date.now()): { finance: Finance; error?: string } {
  if (input.simulationAcknowledged !== true) return { finance: f, error: 'Konfirmasi simulasi diperlukan.' };
  const stamp = new Date(now).toISOString();
  if (input.action === 'request') {
    if (input.requestId && f.withdrawals.some((w) => w.id === input.requestId)) return { finance: f };
    const err = validateWithdrawal(Number(input.amountIdr), f.availableIdr, input.bank ?? '', input.accountLast4 ?? '');
    if (err) return { finance: f, error: err };
    const w: FinWithdrawal = { id: input.requestId ?? `demo-w-${now}`, amountIdr: Number(input.amountIdr), requestedAt: stamp, updatedAt: stamp, bank: input.bank!.trim(), accountLast4: input.accountLast4!, status: 'processing' };
    return { finance: reconcile({ ...f, withdrawals: [w, ...f.withdrawals] }) };
  }
  const w = f.withdrawals.find((x) => x.id === input.withdrawalId);
  if (!w || w.status !== 'processing') return { finance: f, error: 'Penarikan ini tidak sedang diproses.' };
  const status = input.action === 'succeed' ? 'succeeded' : 'failed';
  return { finance: reconcile({ ...f, withdrawals: f.withdrawals.map((x) => (x.id === w.id ? { ...x, status, updatedAt: stamp } : x)) }) };
}

export const rp = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;
