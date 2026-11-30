import { addDays, dateKey, HydrationEntry, startOfDay, TARGET_MAX, TARGET_MIN } from './hydration';

/** Structural mirrors of the API schema so this file stays pure and testable. */
export interface FDay { date: string; totalMl: number; targetMl: number; lastDrinkAt: string | null }
export interface FConnection {
  id: string; username: string; direction: 'incoming' | 'outgoing'; status: 'pending' | 'accepted';
  mySharingConsent: boolean; peerSharingConsent: boolean;
  sharingEnabled: boolean; sharingLastDrinkTime: boolean; pushEnabled: boolean; days: FDay[]; syncedAt: string | null;
}
export interface FReminder { id: string; username: string; createdAt: string; read: boolean; pushStatus: 'queued' | 'failed' }
export interface FDashboard {
  username: string | null; sharingEnabled: boolean; sharingLastDrinkTime: boolean; pushEnabled: boolean; consentToken: string | null; revision: number;
  connections: FConnection[]; reminders: FReminder[]; serverTime: string; retentionDays: number;
}
export type FAction = 'set_profile' | 'request' | 'accept' | 'set_connection_consent' | 'reject' | 'cancel' | 'disconnect' | 'remind' | 'read_reminders';
export interface FInput { action: FAction; username?: string; connectionId?: string; enabled?: boolean; consentAcknowledged?: boolean }

export const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
export const normalizeUsername = (v: string) => v.trim().toLowerCase().replace(/^@/, '');
export const isValidUsername = (v: string) => USERNAME_RE.test(v);
export const FAMILY_DAYS = 14;

/** Full 14-day replacement snapshot, oldest first, zero days included so deletions propagate. */
export function buildFamilyDays(entries: HydrationEntry[], targetFor: (t: number) => number, now = Date.now(), n = FAMILY_DAYS): FDay[] {
  const today = startOfDay(now);
  const from = addDays(today, -(n - 1));
  const totals = new Map<string, number>();
  const latest = new Map<string, number>();
  for (const e of entries) {
    if (e.timestamp < from || e.timestamp >= addDays(today, 1)) continue;
    const k = dateKey(e.timestamp);
    totals.set(k, (totals.get(k) ?? 0) + e.amountMl);
    latest.set(k, Math.max(latest.get(k) ?? 0, e.timestamp));
  }
  const out: FDay[] = [];
  for (let i = 0; i < n; i++) {
    const t = addDays(from, i);
    const k = dateKey(t);
    out.push({
      date: k,
      totalMl: Math.min(100000, Math.max(0, Math.round(totals.get(k) ?? 0))),
      targetMl: Math.min(TARGET_MAX, Math.max(TARGET_MIN, Math.round(targetFor(t)))),
      lastDrinkAt: latest.has(k) ? new Date(latest.get(k)!).toISOString() : null,
    });
  }
  return out;
}

export function snapshotSignature(token: string, days: FDay[]) {
  return `${token}|${days.map((d) => `${d.date}:${d.totalMl}:${d.targetMl}:${d.lastDrinkAt ?? ''}`).join(',')}`;
}

export function weekSummary(days: FDay[], todayKey: string) {
  const sorted = [...days].filter((d) => d.date <= todayKey).sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
  const total = sorted.reduce((s, d) => s + d.totalMl, 0);
  const met = sorted.filter((d) => d.totalMl >= d.targetMl).length;
  return { days: sorted, total, met, avg: sorted.length ? Math.round(total / sorted.length) : 0 };
}

export const canSeeProgress = (me: FDashboard, c: FConnection) => c.status === 'accepted' && me.sharingEnabled && c.sharingEnabled;

/* ---------------- Demo (local only, never hits the server) ---------------- */

export const DEMO_DIRECTORY = ['rina_ibu', 'budi_ayah', 'nadia_adik', 'dimas_teman'];
export interface DemoFamilyState { dashboard: FDashboard; sentReminders: Record<string, number[]> }

function demoDays(seed: number, now: number, target: number): FDay[] {
  const pattern = [0.82, 1.04, 0.66, 1.1, 0.93, 0.48, 1.02, 0.88, 0.71, 1.06, 0.97, 0.59, 1.0, 0.36];
  return buildFamilyDays([], () => target, now).map((d, i) => ({
    ...d, totalMl: Math.round((pattern[(i + seed) % pattern.length] * target) / 50) * 50,
    lastDrinkAt: d.date === dateKey(now)
      ? new Date(now - Math.min(32 * 60_000, now - startOfDay(now))).toISOString()
      : null,
  }));
}

export function createDemoFamily(now = Date.now()): DemoFamilyState {
  const iso = (ms: number) => new Date(now - ms).toISOString();
  return {
    sentReminders: {},
    dashboard: {
      username: 'satria_demo', sharingEnabled: true, sharingLastDrinkTime: true, pushEnabled: false, consentToken: 'demo-token-2', revision: 2, retentionDays: 14,
      serverTime: new Date(now).toISOString(),
      connections: [
        { id: 'demo-c1', username: 'rina_ibu', direction: 'outgoing', status: 'accepted', mySharingConsent: true, peerSharingConsent: true, sharingEnabled: true, sharingLastDrinkTime: true, pushEnabled: true, days: demoDays(0, now, 2250), syncedAt: iso(42 * 60000) },
      ],
      reminders: [{ id: 'demo-r1', username: 'rina_ibu', createdAt: iso(25 * 60000), read: false, pushStatus: 'queued' }],
    },
  };
}

export function demoFamilyReduce(state: DemoFamilyState, input: FInput, now = Date.now()): { state: DemoFamilyState; error?: string } {
  const d = state.dashboard;
  const conn = (id?: string) => d.connections.find((c) => c.id === id);
  const next = (patch: Partial<FDashboard>, sent = state.sentReminders) => ({
    state: { sentReminders: sent, dashboard: { ...d, ...patch, serverTime: new Date(now).toISOString() } },
  });
  switch (input.action) {
    case 'set_profile': {
      const u = normalizeUsername(input.username ?? '');
      if (!isValidUsername(u)) return { state, error: 'Username 3-24 karakter: huruf kecil, angka, atau garis bawah.' };
      if (DEMO_DIRECTORY.includes(u)) return { state, error: 'Username sudah dipakai.' };
      return next({ username: u });
    }
    case 'request': {
      if (input.consentAcknowledged !== true) return { state, error: 'Persetujuan berbagi khusus koneksi ini diperlukan.' };
      if (!d.username) return { state, error: 'Atur username terlebih dahulu.' };
      const u = normalizeUsername(input.username ?? '');
      if (u === d.username) return { state, error: 'Tidak bisa terhubung dengan diri sendiri.' };
      if (!DEMO_DIRECTORY.includes(u)) return { state, error: 'Username tidak ditemukan di data contoh.' };
      const existing = d.connections.find((c) => c.username === u);
      if (existing?.status === 'accepted' || existing?.direction === 'outgoing') return { state, error: 'Sudah terhubung atau permintaan sudah dikirim.' };
      if (existing && existing.direction === 'incoming') {
        return next({ connections: d.connections.map((c) => (c.id === existing.id ? { ...c, status: 'accepted', mySharingConsent: true, peerSharingConsent: true, sharingEnabled: true, sharingLastDrinkTime: true, days: demoDays(3, now, 2500), syncedAt: new Date(now).toISOString() } : c)) });
      }
      return next({ connections: [...d.connections, { id: `demo-${now}`, username: u, direction: 'outgoing', status: 'pending', mySharingConsent: true, peerSharingConsent: false, sharingEnabled: false, sharingLastDrinkTime: false, pushEnabled: false, days: [], syncedAt: null }] });
    }
    case 'accept': {
      const c = conn(input.connectionId);
      if (!c || c.direction !== 'incoming' || c.status !== 'pending') return { state, error: 'Permintaan tidak ditemukan.' };
      if (input.consentAcknowledged !== true) return { state, error: 'Persetujuan berbagi khusus koneksi ini diperlukan.' };
      return next({ connections: d.connections.map((x) => (x.id === c.id ? { ...x, status: 'accepted', mySharingConsent: true, peerSharingConsent: true, sharingEnabled: true, sharingLastDrinkTime: true, days: demoDays(3, now, 2500), syncedAt: new Date(now).toISOString() } : x)) });
    }
    case 'set_connection_consent': {
      const c = conn(input.connectionId);
      if (!c || c.status !== 'accepted') return { state, error: 'Koneksi tidak ditemukan.' };
      if (input.enabled !== true || input.consentAcknowledged !== true) return { state, error: 'Persetujuan berbagi khusus koneksi ini diperlukan.' };
      return next({ connections: d.connections.map((x) => (x.id === c.id
        ? { ...x, mySharingConsent: true, peerSharingConsent: true, sharingEnabled: true, sharingLastDrinkTime: true, days: demoDays(3, now, 2500), syncedAt: new Date(now).toISOString() }
        : x)) });
    }
    case 'reject':
    case 'cancel':
    case 'disconnect': {
      const c = conn(input.connectionId);
      const ok = c && (input.action === 'reject' ? c.direction === 'incoming' && c.status === 'pending'
        : input.action === 'cancel' ? c.direction === 'outgoing' && c.status === 'pending' : c.status === 'accepted');
      if (!c || !ok) return { state, error: 'Koneksi tidak ditemukan.' };
      return next({ connections: d.connections.filter((x) => x.id !== c.id) });
    }
    case 'remind': {
      const c = conn(input.connectionId);
      if (!c || c.status !== 'accepted') return { state, error: 'Hanya untuk koneksi yang disetujui.' };
      const hour = now - 3600000;
      const mine = (state.sentReminders[c.username] ?? []).filter((t) => t > hour);
      if (mine.length >= 1) return { state, error: 'Pengingat ke orang ini sudah dikirim dalam 1 jam terakhir.' };
      const all = Object.values(state.sentReminders).flat().filter((t) => t > hour);
      if (all.length >= 10) return { state, error: 'Batas 10 pengingat per jam tercapai.' };
      return next({}, { ...state.sentReminders, [c.username]: [...mine, now] });
    }
    case 'read_reminders':
      return next({ reminders: d.reminders.map((r) => ({ ...r, read: true })) });
    default:
      return { state, error: 'Aksi tidak dikenal.' };
  }
}
