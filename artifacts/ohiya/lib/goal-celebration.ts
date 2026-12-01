export function crossedGoalTarget(
  previous: { owner: string; day: string; consumed: number; target: number } | null,
  current: { owner: string; day: string; consumed: number; target: number },
) {
  return Boolean(
    previous
    && previous.owner === current.owner
    && previous.day === current.day
    && previous.target === current.target
    && previous.consumed < current.target
    && current.consumed >= current.target
  );
}
