import { describe, it, expect, vi } from 'vitest';

const { order, range, select, from } = vi.hoisted(() => {
  const range = vi.fn(async () => ({ data: [
    { class_id: 'over-limit', date: '2026-12-01', topic: 'Extra Session' },
    { class_id: 'over-limit', date: '2026-11-24', topic: 'Final Planned Session' },
    { class_id: 'over-limit', date: '2026-11-24', topic: 'Final Planned Session' },
  ], error: null }));
  const order = vi.fn();
  const query = { order, range };
  order.mockReturnValue(query);
  const select = vi.fn(() => query);
  const from = vi.fn(() => ({ select }));
  return { order, range, select, from };
});

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from } }));

import { fetchAttendanceSessionStats } from './fetchAllAttendance';

describe('attendance dates for class projections', () => {
  it('loads latest dates with stable pagination and preserves date/topic session counts', async () => {
    const stats = await fetchAttendanceSessionStats();
    expect(from).toHaveBeenCalledWith('attendance');
    expect(select).toHaveBeenCalledWith('class_id, date, topic');
    expect(order).toHaveBeenCalledWith('date', { ascending: false });
    expect(order).toHaveBeenCalledWith('id', { ascending: true });
    expect(range).toHaveBeenCalledWith(0, 999);
    expect(stats.lastDates['over-limit']).toBe('2026-12-01');
    expect(stats.counts['over-limit']).toBe(2);
  });
});