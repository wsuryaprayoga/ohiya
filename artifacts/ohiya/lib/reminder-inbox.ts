import type { Settings } from './hydration';

export type ScheduledMessage = { id: string; timestamp: number; read: boolean };
export type InboxState = { cursor: number; schedule: string; messages: ScheduledMessage[] };
const WEEK = 7 * 86400000;
export const scheduleKey = (s: Settings['reminder']) => `${s.enabled}:${s.startHour}:${s.endHour}:${s.intervalHours}`;
export function chronologicalInbox<T extends { id: string; timestamp: number }>(messages: T[], now: number) {
  return messages.filter((m) => Number.isFinite(m.timestamp) && m.timestamp <= now)
    .sort((a, b) => b.timestamp - a.timestamp || a.id.localeCompare(b.id));
}

/** Materialize only elapsed slots. First use / changed settings begin now, not in the past. */
export function advanceInbox(state: InboxState | null, schedule: Settings['reminder'], now: number): InboxState {
  const key = scheduleKey(schedule);
  const messages = (state?.messages ?? []).filter((m) => m.timestamp <= now && m.timestamp >= now - WEEK);
  const from = state?.schedule === key ? Math.max(state.cursor, now - WEEK) : now;
  if (schedule.enabled && Number.isFinite(schedule.intervalHours) && schedule.intervalHours > 0
    && schedule.startHour >= 0 && schedule.endHour <= 23 && schedule.startHour <= schedule.endHour) {
    const day = new Date(from);
    day.setHours(0, 0, 0, 0);
    for (; day.getTime() <= now; day.setDate(day.getDate() + 1)) {
      for (let hour = schedule.startHour; hour <= schedule.endHour; hour += schedule.intervalHours) {
        const slot = new Date(day);
        slot.setHours(hour, 0, 0, 0);
        const timestamp = slot.getTime();
        const id = `schedule-${timestamp}`;
        if (timestamp > from && timestamp <= now && !messages.some((m) => m.id === id)) {
          messages.push({ id, timestamp, read: false });
        }
      }
    }
  }
  return { cursor: now, schedule: key, messages: messages.sort((a, b) => b.timestamp - a.timestamp).slice(0, 100) };
}

export function parseInbox(raw: string | null): InboxState | null {
  if (!raw) return null;
  const data = JSON.parse(raw) as InboxState;
  if (!Number.isFinite(data.cursor) || typeof data.schedule !== 'string' || !Array.isArray(data.messages)
    || data.messages.some((m) => typeof m.id !== 'string' || !Number.isFinite(m.timestamp) || typeof m.read !== 'boolean')) {
    throw new Error('Riwayat pengingat tidak dapat dibaca.');
  }
  return data;
}
