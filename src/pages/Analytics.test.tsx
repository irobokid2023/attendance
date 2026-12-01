import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), media: vi.fn(), classes: vi.fn(), role: 'admin' }));
vi.mock('@/lib/classProgress', async importOriginal => ({ ...(await importOriginal<object>()), fetchClassProgress: mocks.classes }));
vi.mock('@/lib/mediaReporting', () => ({ fetchMediaReport: mocks.media }));
vi.mock('@/lib/reporting', async importOriginal => ({ ...(await importOriginal<object>()), fetchReport: mocks.fetch }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-a' }, role: mocks.role, loading: false }) }));
vi.mock('@/hooks/useReportingRefresh', () => ({ useReportingRefresh: () => {} }));
vi.mock('@/components/DashboardLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('react-router-dom', () => ({ Navigate: () => null }));
vi.mock('recharts', () => Object.fromEntries(['ResponsiveContainer', 'BarChart', 'Bar', 'XAxis', 'YAxis', 'Tooltip', 'CartesianGrid', 'PieChart', 'Pie', 'Cell', 'Legend'].map(name => [name, () => null])));
import Analytics from './Analytics';

const overview = { schools: 2, classes: 3, students: 5, records: 3, attended: 2, sessions: 2 };
const enrollment = { kidsByProgram: [], kidsBySchool: [], classesBySchool: [], classesByDay: [] };

afterEach(() => { cleanup(); mocks.fetch.mockReset(); mocks.media.mockReset(); mocks.classes.mockReset(); mocks.role = 'admin'; });
function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><Analytics /></QueryClientProvider>);
}
describe('Analytics request boundaries', () => {
  it('loads only overview and Enrollment until another tab opens, then reuses cached summaries', async () => {
    mocks.fetch.mockImplementation(async section => section === 'overview' ? overview : section === 'enrollment' ? enrollment : { attendanceByProgram: [], attendanceBySchool: [] });
    open();
    await waitFor(() => expect(screen.getByText('66.7%')).toBeInTheDocument());
    expect(mocks.fetch.mock.calls.map(call => call[0])).toEqual(['overview', 'enrollment']);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Attendance' }), { button: 0, ctrlKey: false });
    await waitFor(() => expect(mocks.fetch.mock.calls.map(call => call[0])).toEqual(['overview', 'enrollment', 'attendance']));
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Enrollment' }), { button: 0, ctrlKey: false });
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
  });
  it('keeps overview totals when a tab fails instead of reporting false zero attendance', async () => {
    mocks.fetch.mockImplementation(async section => {
      if (section === 'overview') return overview;
      if (section === 'enrollment') return enrollment;
      throw new Error('offline');
    });
    open();
    await screen.findByText('66.7%');
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Attendance' }), { button: 0, ctrlKey: false });
    await screen.findByRole('alert');
    expect(screen.getByText('66.7%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry section' })).toBeInTheDocument();
  });
  it('does not request Analytics for an instructor', () => {
    mocks.role = 'instructor';
    open();
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.media).not.toHaveBeenCalled();
    expect(mocks.classes).not.toHaveBeenCalled();
  });
  it('loads class progress only when Classes opens and caches the summary separately', async () => {
    mocks.fetch.mockImplementation(async section => section === 'overview' ? overview : enrollment);
    mocks.classes.mockResolvedValue([{ id: 'class-a', school: 'School A', className: 'Robotics - VII - G', day: 'Monday', planned: 5, conducted: 2, remaining: 3, tentativeLastDate: '2026-12-28' }]);
    open();
    await screen.findByText('66.7%');
    expect(mocks.classes).not.toHaveBeenCalled();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Classes' }), { button: 0, ctrlKey: false });
    await screen.findByText('Robotics - VII - G');
    expect(mocks.classes).toHaveBeenCalledTimes(1);
    expect(mocks.fetch.mock.calls.map(call => call[0])).toEqual(['overview', 'enrollment']);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Enrollment' }), { button: 0, ctrlKey: false });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Classes' }), { button: 0, ctrlKey: false });
    expect(mocks.classes).toHaveBeenCalledTimes(1);
  });
  it('loads Media only on its tab and reuses its user-scoped cached report', async () => {
    mocks.fetch.mockImplementation(async section => section === 'overview' ? overview : enrollment);
    mocks.media.mockResolvedValue({ classes: [{ id: 'class-a', school: 'School A', className: 'Lego Robotics - VII - G', day: 'Tuesday', timing: '9:00 AM', instructors: 'Teacher A', venue: 'Lab', sessions: 20, count: 7 }] });
    open();
    await screen.findByText('66.7%');
    expect(mocks.media).not.toHaveBeenCalled();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Media' }), { button: 0, ctrlKey: false });
    await screen.findByText('Lego Robotics - VII - G');
    expect(mocks.media).toHaveBeenCalledTimes(1);
    expect(mocks.fetch.mock.calls.map(call => call[0])).toEqual(['overview', 'enrollment']);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Enrollment' }), { button: 0, ctrlKey: false });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Media' }), { button: 0, ctrlKey: false });
    expect(mocks.media).toHaveBeenCalledTimes(1);
  });
});