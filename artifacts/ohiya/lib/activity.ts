/**
 * Step counting rules (device-local only, never uploaded).
 * - Android: expo-sensors only reports steps while the app is in the foreground, counted
 *   from the moment we subscribe. Each new subscription (resume/restart) starts a fresh
 *   session, so only positive deltas inside a session are added: no double counting.
 * - iOS: today's total is queried from the motion coprocessor (midnight -> now).
 * - A new local calendar day always resets the count to zero.
 */
export interface StepState {
  date: string;
  steps: number;
  /** Last cumulative reading of the current watch session; null right after subscribing. */
  lastSeen: number | null;
}

export function rollDay(state: StepState, today: string): StepState {
  return state.date === today ? state : { date: today, steps: 0, lastSeen: state.lastSeen };
}

export function startSession(state: StepState, today: string): StepState {
  return { ...rollDay(state, today), lastSeen: null };
}

export function applyWatchReading(state: StepState, today: string, cumulative: number): StepState {
  const s = rollDay(state, today);
  if (!Number.isFinite(cumulative) || cumulative < 0) return s;
  const prev = s.lastSeen ?? 0;
  const delta = cumulative >= prev ? cumulative - prev : cumulative;
  return { date: s.date, steps: s.steps + Math.max(0, Math.round(delta)), lastSeen: cumulative };
}

export function sanitizeStepState(raw: unknown, today: string): StepState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<StepState>;
  if (o.date !== today || typeof o.steps !== 'number' || !Number.isFinite(o.steps) || o.steps < 0) {
    return { date: today, steps: 0, lastSeen: null };
  }
  return { date: today, steps: Math.round(o.steps), lastSeen: null };
}

/** Merge the Android service's local snapshot without replacing a higher same-day reading. */
export function mergeBackgroundStepCount(
  current: StepState,
  today: string,
  snapshotDay: string,
  snapshotSteps: number,
): StepState {
  const base = rollDay(current, today);
  if (snapshotDay !== today || !Number.isFinite(snapshotSteps) || snapshotSteps < 0) return base;
  return { date: today, steps: Math.max(base.steps, Math.round(snapshotSteps)), lastSeen: null };
}
