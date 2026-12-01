import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { analyticsRate, dashboardRate, reportPage, paymentsSchema, overviewSchema } from './reporting';
import { isAttended } from './attendanceUtils';

describe('reporting rules', () => {
  it.each(['present', 'kit', 'quiz'])('%s counts as attended', status => {
    expect(isAttended(status)).toBe(true);
  });
  it('Analytics includes all records in its denominator and rounds to one decimal', () => {
    expect(analyticsRate(2, 3)).toBe(66.7);
  });
  it('Dashboard uses attended plus absent only and rounds to an integer', () => {
    expect(dashboardRate(2, 1)).toBe(67);
  });
  it('empty attendance produces zero, not an invalid number', () => {
    expect(analyticsRate(0, 0)).toBe(0);
    expect(dashboardRate(0, 0)).toBe(0);
  });
  it('summary tables show 10 rows per page without losing the remaining groups', () => {
    const rows = Array.from({ length: 25 }, (_, i) => i);
    expect(reportPage(rows, 1).rows).toEqual(rows.slice(0, 10));
    expect(reportPage(rows, 2).rows).toEqual(rows.slice(10, 20));
    expect(reportPage(rows, 3).rows).toEqual([20, 21, 22, 23, 24]);
  });
  it('invalid summaries cannot be presented as complete zero totals', () => {
    expect(overviewSchema.safeParse({}).success).toBe(false);
    expect(paymentsSchema.safeParse({ paymentsBySchool: [{ school: 'School', paid: null }] }).success).toBe(false);
  });
});