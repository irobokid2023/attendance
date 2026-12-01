import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { computeLastSessionDate } from '@/lib/lastSessionDate';

export function sessionsLeft(planned: number | null | undefined, conducted: number): number | null {
  return planned && planned > 0 ? Math.max(0, planned - conducted) : null;
}

const classProgressSchema = z.array(z.object({
  id: z.string(), school: z.string(), className: z.string(), day: z.string().nullable(),
  planned: z.number().nullable(), conducted: z.number().nonnegative(), lastAttendance: z.string().nullable(),
  holidays: z.array(z.object({ date: z.string(), end_date: z.string().nullable() })),
}));

export function projectClassProgress(data: unknown, today: string) {
  return classProgressSchema.parse(data).map(row => ({
    ...row,
    remaining: sessionsLeft(row.planned, row.conducted),
    tentativeLastDate: computeLastSessionDate({
      planned: row.planned, conducted: row.conducted, lastAttendance: row.lastAttendance ?? undefined,
      day: row.day, holidays: row.holidays.flatMap(h => h.date ? [{ date: h.date, end_date: h.end_date ?? null }] : []), today,
    }),
  }));
}

export type ClassProgress = ReturnType<typeof projectClassProgress>;

export async function fetchClassProgress(today: string, signal?: AbortSignal): Promise<ClassProgress> {
  let request = supabase.rpc('analytics_class_progress');
  if (signal) request = request.abortSignal(signal);
  const { data, error } = await request;
  if (error) throw error;
  return projectClassProgress(data, today);
}

export function formatProgressDate(iso: string | null): string {
  if (!iso) return '—';
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}