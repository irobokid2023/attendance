export interface SessionLimitClass {
  id: string;
  school_id: string;
  num_sessions: number | null;
}

export function exceedsSessionLimit(conducted: number | undefined, planned: number | null): boolean {
  return (conducted ?? 0) > (planned ?? 0);
}

export function schoolsExceedingSessionLimits(
  classes: readonly SessionLimitClass[],
  counts: Readonly<Record<string, number>>,
): Set<string> {
  return new Set(classes
    .filter((cls) => exceedsSessionLimit(counts[cls.id], cls.num_sessions))
    .map((cls) => cls.school_id));
}