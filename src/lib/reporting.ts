import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';

export const REPORT_STALE_MS = 60_000;
export const REPORT_PAGE_SIZE = 10;
export const reportSections = ['enrollment', 'attendance', 'payments'] as const;
export type ReportSection = typeof reportSections[number];
const number = z.number().finite().nonnegative();
export const overviewSchema = z.object({ schools: number, classes: number, students: number, records: number, attended: number, sessions: number });
export const dashboardSchema = z.object({ schools: number, classes: number, students: number, todayPresent: number, todayAbsent: number });
export const enrollmentSchema = z.object({
  kidsByProgram: z.array(z.object({ program_name: z.string(), count: number })),
  kidsBySchool: z.array(z.object({ id: z.string(), school_name: z.string(), count: number })),
  classesBySchool: z.array(z.object({ id: z.string(), school: z.string(), count: number })),
  classesByDay: z.array(z.object({ day: z.string(), count: number })),
});
export const attendanceSchema = z.object({
  attendanceByProgram: z.array(z.object({ program: z.string(), students: number, records: number, rate: number })),
  attendanceBySchool: z.array(z.object({ id: z.string(), school: z.string(), programs: number, students: number, records: number, rate: number })),
});
export const paymentsSchema = z.object({ paymentsBySchool: z.array(z.object({ id: z.string(), school: z.string(), paid: number, pending: number, total: number })) });
export type Overview = z.infer<typeof overviewSchema>;
export type Enrollment = z.infer<typeof enrollmentSchema>;
export type AttendanceReport = z.infer<typeof attendanceSchema>;
export type PaymentsReport = z.infer<typeof paymentsSchema>;

export async function fetchReport(section: 'overview', signal?: AbortSignal): Promise<Overview>;
export async function fetchReport(section: ReportSection, signal?: AbortSignal): Promise<Enrollment | AttendanceReport | PaymentsReport>;
export async function fetchReport(section: 'overview' | ReportSection, signal?: AbortSignal) {
  let request = supabase.rpc('analytics_summary', { _section: section });
  if (signal) request = request.abortSignal(signal);
  const { data, error } = await request;
  if (error) throw error;
  const schema = { overview: overviewSchema, enrollment: enrollmentSchema, attendance: attendanceSchema, payments: paymentsSchema }[section];
  return schema.parse(data);
}

export async function fetchDashboard(day: string, signal?: AbortSignal) {
  let request = supabase.rpc('dashboard_summary', { _day: day });
  if (signal) request = request.abortSignal(signal);
  const { data, error } = await request;
  if (error) throw error;
  return dashboardSchema.parse(data);
}

export function analyticsRate(attended: number, records: number) {
  return records ? Math.round((attended / records) * 1000) / 10 : 0;
}
export function dashboardRate(attended: number, absent: number) {
  return attended + absent ? Math.round((attended / (attended + absent)) * 100) : 0;
}
export function reportPage<T>(rows: T[], page: number) {
  const pages = Math.max(1, Math.ceil(rows.length / REPORT_PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: rows.slice((current - 1) * REPORT_PAGE_SIZE, current * REPORT_PAGE_SIZE), pages, current };
}