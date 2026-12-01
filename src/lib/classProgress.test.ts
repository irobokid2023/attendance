import { describe, expect, it } from 'vitest';
import { projectClassProgress, sessionsLeft } from './classProgress';
import { vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

describe('remaining class sessions', () => {
  it('subtracts conducted sessions from the planned total', () => {
    expect(sessionsLeft(5, 2)).toBe(3);
  });
  it('shows zero rather than negative sessions for over-limit classes', () => {
    expect(sessionsLeft(3, 5)).toBe(0);
  });
  it('does not invent a session target when none was entered', () => {
    expect(sessionsLeft(null, 2)).toBeNull();
    expect(sessionsLeft(0, 2)).toBeNull();
  });
});

const row = { id: 'class-a', school: 'School A', className: 'Robotics - VII - G', day: 'Monday', planned: 5, conducted: 2, lastAttendance: '2026-11-30', holidays: [{ date: '2026-12-13', end_date: '2026-12-15' }] };
describe('Analytics class projection', () => {
  it('uses marked sessions, planned sessions and the school holiday ranges', () => {
    expect(projectClassProgress([row], '2026-12-01')[0]).toMatchObject({ remaining: 3, tentativeLastDate: '2026-12-28' });
  });
  it('uses the latest attendance date after exceeding the planned total', () => {
    expect(projectClassProgress([{ ...row, conducted: 6, lastAttendance: '2026-12-01' }], '2026-12-01')[0]).toMatchObject({ remaining: 0, tentativeLastDate: '2026-12-01' });
  });
});