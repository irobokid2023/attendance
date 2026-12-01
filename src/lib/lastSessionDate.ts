export interface HolidayRange { date: string; end_date: string | null }

const DAY_INDEX: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };

const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromISO = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

/**
 * Last session date for a class. If all planned sessions are done, returns the
 * latest attended date. Otherwise projects remaining sessions forward on the
 * class's weekday(s), skipping the school's holidays.
 */
export function computeLastSessionDate(opts: {
  planned: number | null; conducted: number; lastAttendance?: string;
  day: string | null; holidays: readonly HolidayRange[]; today: string;
}): string | null {
  const { planned, conducted, lastAttendance, day, holidays, today } = opts;
  if (!planned || planned <= 0) return lastAttendance ?? null;
  if (conducted >= planned) return lastAttendance ?? null;
  const days = new Set((day ?? '').toLowerCase().split(/[^a-z]+/).map((d) => DAY_INDEX[d]).filter((n) => n !== undefined));
  if (days.size === 0) return null;
  const isHoliday = (iso: string) => holidays.some((h) => iso >= h.date && iso <= (h.end_date || h.date));
  let cursor = fromISO(lastAttendance && lastAttendance >= today ? lastAttendance : today);
  if (lastAttendance && lastAttendance >= today) cursor.setDate(cursor.getDate() + 1);
  let remaining = planned - conducted;
  let result: string | null = null;
  for (let guard = 0; remaining > 0 && guard < 3660; guard++) {
    const iso = toISO(cursor);
    if (days.has(cursor.getDay()) && !isHoliday(iso)) { result = iso; remaining--; }
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}
