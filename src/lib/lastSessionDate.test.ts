import { describe, it, expect } from 'vitest';
import { computeLastSessionDate } from './lastSessionDate';

describe('computeLastSessionDate', () => {
  it('projects remaining sessions on the class day', () => {
    // 2026-12-01 is Tuesday; 3 remaining Mondays: Dec 7, 14, 21
    expect(computeLastSessionDate({ planned: 5, conducted: 2, lastAttendance: '2026-11-30', day: 'Monday', holidays: [], today: '2026-12-01' })).toBe('2026-12-21');
  });
  it('skips school holidays including ranges', () => {
    expect(computeLastSessionDate({ planned: 5, conducted: 2, lastAttendance: '2026-11-30', day: 'Monday', holidays: [{ date: '2026-12-13', end_date: '2026-12-15' }], today: '2026-12-01' })).toBe('2026-12-28');
  });
  it('returns last attended date when sessions are complete', () => {
    expect(computeLastSessionDate({ planned: 3, conducted: 3, lastAttendance: '2026-11-20', day: 'Monday', holidays: [], today: '2026-12-01' })).toBe('2026-11-20');
  });
  it('uses the latest entered attendance date when conducted sessions exceed the planned total', () => {
    expect(computeLastSessionDate({ planned: 3, conducted: 5, lastAttendance: '2026-12-01', day: 'Monday', holidays: [{ date: '2026-12-01', end_date: '2026-12-02' }], today: '2026-12-01' })).toBe('2026-12-01');
  });
  it('advances an over-limit class date when another attendance session is recorded', () => {
    const options = { planned: 3, conducted: 5, lastAttendance: '2026-11-24', day: 'Monday', holidays: [], today: '2026-12-01' };
    expect(computeLastSessionDate(options)).toBe('2026-11-24');
    expect(computeLastSessionDate({ ...options, conducted: 6, lastAttendance: '2026-12-01' })).toBe('2026-12-01');
  });
});
