import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ReportPagination from '@/components/ReportPagination';
import { useReportingRefresh } from '@/hooks/useReportingRefresh';
import { analyticsRate, fetchReport, reportPage, REPORT_PAGE_SIZE, REPORT_STALE_MS, type Enrollment, type AttendanceReport } from '@/lib/reporting';
import { fetchMediaReport, type MediaReport } from '@/lib/mediaReporting';
import { fetchClassProgress, formatProgressDate } from '@/lib/classProgress';
import { format } from 'date-fns';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import DashboardLayout from '@/components/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { BarChart3, Users, School as SchoolIcon, GraduationCap, TrendingUp, Percent, Download, FileText, RefreshCw, Search, CalendarDays, X, Images } from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell,
} from 'recharts';

const COLORS = ['hsl(var(--primary))', 'hsl(var(--success))', 'hsl(var(--warning))', 'hsl(var(--accent))', 'hsl(var(--destructive))'];

const rateBadge = (rate: number): 'default' | 'secondary' | 'destructive' =>
  rate >= 80 ? 'default' : rate >= 60 ? 'secondary' : 'destructive';

type Tab = 'programs' | 'schools' | 'attendance' | 'schedule' | 'media' | 'classes';
type Sort = 'high' | 'low' | 'az';
type Band = 'all' | 'good' | 'average' | 'low';

const inBand = (rate: number, band: Band) =>
  band === 'all' || (band === 'good' ? rate >= 80 : band === 'average' ? rate >= 60 && rate < 80 : rate < 60);

function refine<T>(rows: T[], search: string, name: (r: T) => string, value: (r: T) => number, sort: Sort) {
  const q = search.trim().toLowerCase();
  const out = q ? rows.filter(r => name(r).toLowerCase().includes(q)) : [...rows];
  out.sort((a, b) => sort === 'az' ? name(a).localeCompare(name(b)) : sort === 'high' ? value(b) - value(a) : value(a) - value(b));
  return out;
}

const Analytics = () => {
  const { user, role, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<Tab>('programs');
  const [pages, setPages] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('high');
  const [band, setBand] = useState<Band>('all');
  const [exporting, setExporting] = useState(false);
  const client = useQueryClient();
  const key = ['reporting', user?.id, 'analytics'];
  const enabled = Boolean(user) && role === 'admin';
  const sectionName = tab === 'attendance' ? 'attendance' : 'enrollment';
  const today = format(new Date(), 'yyyy-MM-dd');
  const overview = useQuery({ queryKey: [...key, 'overview'], queryFn: ({ signal }) => fetchReport('overview', signal), enabled, staleTime: REPORT_STALE_MS, retry: false });
  const reportSection = useQuery({ queryKey: [...key, sectionName], queryFn: ({ signal }) => fetchReport(sectionName, signal), enabled: enabled && tab !== 'media' && tab !== 'classes', staleTime: REPORT_STALE_MS, retry: false });
  const mediaSection = useQuery({ queryKey: [...key, 'media'], queryFn: ({ signal }) => fetchMediaReport(signal), enabled: enabled && tab === 'media', staleTime: REPORT_STALE_MS, retry: false });
  const classSection = useQuery({ queryKey: [...key, 'classes', today], queryFn: ({ signal }) => fetchClassProgress(today, signal), enabled: enabled && tab === 'classes', staleTime: REPORT_STALE_MS, retry: false });
  const section = tab === 'classes' ? classSection : tab === 'media' ? mediaSection : reportSection;
  useReportingRefresh(user?.id, 'analytics', enabled);
  const enrollment = client.getQueryData<Enrollment>([...key, 'enrollment']);
  const attendanceData = client.getQueryData<AttendanceReport>([...key, 'attendance']);
  const mediaData = client.getQueryData<MediaReport>([...key, 'media']);
  const mediaClasses = useMemo(() => refine(mediaData?.classes ?? [], search, r => `${r.className} ${r.school} ${r.day} ${r.instructors} ${r.venue}`, r => r.count, sort), [mediaData, search, sort]);
  const progressClasses = useMemo(() => refine(classSection.data ?? [], search, r => `${r.school} ${r.className} ${r.day ?? ''}`, r => r.conducted, sort), [classSection.data, search, sort]);

  const kidsByProgram = useMemo(() => refine(enrollment?.kidsByProgram ?? [], search, r => r.program_name, r => r.count, sort), [enrollment, search, sort]);
  const kidsBySchool = useMemo(() => refine(enrollment?.kidsBySchool ?? [], search, r => r.school_name, r => r.count, sort), [enrollment, search, sort]);
  const classesBySchool = useMemo(() => refine(enrollment?.classesBySchool ?? [], search, r => r.school, r => r.count, sort), [enrollment, search, sort]);
  const classesByDay = enrollment?.classesByDay ?? [];
  const attendanceByProgram = useMemo(() => refine((attendanceData?.attendanceByProgram ?? []).filter(r => inBand(r.rate, band)), search, r => r.program, r => r.rate, sort), [attendanceData, search, sort, band]);
  const attendanceBySchool = useMemo(() => refine((attendanceData?.attendanceBySchool ?? []).filter(r => inBand(r.rate, band)), search, r => r.school, r => r.rate, sort), [attendanceData, search, sort, band]);

  const overallAttendance = overview.data ? analyticsRate(overview.data.attended, overview.data.records) : 0;
  const refreshing = overview.isFetching || section.isFetching;
  const updatedAt = Math.min(overview.dataUpdatedAt || Infinity, section.dataUpdatedAt || Infinity);
  const lastUpdated = Number.isFinite(updatedAt) ? new Date(updatedAt) : null;
  const filtersActive = search !== '' || sort !== 'high' || band !== 'all';
  const resetPages = () => setPages({});
  const resetFilters = () => { setSearch(''); setSort('high'); setBand('all'); resetPages(); };
  const pageOf = (name: string) => pages[name] ?? 1;
  const paged = <T,>(name: string, rows: T[]) => reportPage(rows, pageOf(name)).rows;
  const pagination = (name: string, count: number) => <ReportPagination count={count} page={pageOf(name)} onChange={page => setPages(old => ({ ...old, [name]: page }))} />;
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: key, refetchType: 'none' });
    await client.refetchQueries({ queryKey: key, type: 'active' }, { cancelRefetch: false });
  };

  const exportReport = async (format: 'excel' | 'pdf') => {
    const printWindow = format === 'pdf' ? window.open('', '_blank') : null;
    if (format === 'pdf' && !printWindow) { toast.error('Allow pop-ups to open the PDF report.'); return; }
    setExporting(true);
    try {
      const [counts, en, att] = await Promise.all([fetchReport('overview'), fetchReport('enrollment'), fetchReport('attendance')]);
      const e = en as Enrollment;
      const a = att as AttendanceReport;
      client.setQueryData([...key, 'overview'], counts);
      client.setQueryData([...key, 'enrollment'], e);
      client.setQueryData([...key, 'attendance'], a);
      const sheets: { name: string; rows: Record<string, string | number>[] }[] = [
        { name: 'Kids by Program', rows: e.kidsByProgram.map((r, i) => ({ '#': i + 1, 'Program Name': r.program_name, 'Total Kids Enrolled': r.count })) },
        { name: 'Kids by School', rows: e.kidsBySchool.map((r, i) => ({ '#': i + 1, 'School Name': r.school_name, 'Total Kids Enrolled': r.count })) },
        { name: 'Classes by School', rows: e.classesBySchool.map((r, i) => ({ '#': i + 1, School: r.school, Classes: r.count })) },
        { name: 'Classes by Day', rows: e.classesByDay.map(r => ({ Day: r.day, Classes: r.count })) },
        { name: 'Attendance by Program', rows: a.attendanceByProgram.map(r => ({ Program: r.program, Students: r.students, 'Attendance Records': r.records, 'Attendance %': r.rate })) },
        { name: 'Attendance by School', rows: a.attendanceBySchool.map(r => ({ School: r.school, 'Programs / Classes': r.programs, Students: r.students, 'Attendance Records': r.records, 'Attendance %': r.rate })) },
      ];
      if (tab === 'media') {
        const media = await client.fetchQuery({ queryKey: [...key, 'media'], queryFn: ({ signal }) => fetchMediaReport(signal), staleTime: REPORT_STALE_MS });
        sheets.push({ name: 'Media by Class', rows: media.classes.map((r, i) => ({ '#': i + 1, School: r.school, 'Class Name': r.className, Day: r.day, Timing: r.timing, Instructors: r.instructors, Venue: r.venue, Sessions: r.sessions, 'Total Media': r.count })) });
      }
      if (tab === 'classes') {
        const classes = await client.fetchQuery({ queryKey: [...key, 'classes', today], queryFn: ({ signal }) => fetchClassProgress(today, signal), staleTime: REPORT_STALE_MS });
        sheets.push({ name: 'Class Progress', rows: classes.map((r, i) => ({ '#': i + 1, School: r.school, 'Class Name': r.className, Day: r.day ?? '—', 'Planned Sessions': r.planned ?? '—', 'Sessions Conducted': r.conducted, 'Sessions Left': r.remaining ?? '—', 'Tentative last date': formatProgressDate(r.tentativeLastDate) })) });
      }
      if (format === 'excel') {
        const { exportToExcelMultiSheet } = await import('@/lib/exportExcel');
        exportToExcelMultiSheet({ filename: 'Analytics_Report.xlsx', sheets });
      } else {
        const { exportReportingPdf } = await import('@/lib/reportingPdf');
        if (!printWindow) throw new Error('Print window unavailable');
        exportReportingPdf(printWindow, { title: 'Analytics Report', subtitle: `Updated ${new Date().toLocaleString()}`, kpis: [
          { label: 'Schools', value: counts.schools }, { label: 'Classes / Programs', value: counts.classes },
          { label: 'Students', value: counts.students }, { label: 'Sessions Conducted', value: counts.sessions },
          { label: 'Overall Attendance', value: `${analyticsRate(counts.attended, counts.records)}%` },
        ], sections: sheets.map(sheet => ({ heading: sheet.name, headers: sheet.rows.length ? Object.keys(sheet.rows[0]) : [], rows: sheet.rows.map(row => Object.values(row) as (string | number)[]) })) });
      }
      toast.success(`${format === 'excel' ? 'Excel' : 'PDF'} exported`);
    } catch {
      printWindow?.close();
      toast.error('Report could not be exported. Please retry; no partial report was generated.');
    } finally { setExporting(false); }
  };

  if (authLoading) return null;
  if (role !== 'admin') return <Navigate to="/dashboard" replace />;

  const empty = (cols: number, text: string) => <TableRow><TableCell colSpan={cols} className="text-center text-muted-foreground py-6">{text}</TableCell></TableRow>;
  const noMatch = filtersActive ? 'No rows match your filters.' : undefined;

  return (
    <DashboardLayout>
      <div className="page-header flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2"><BarChart3 className="w-6 h-6" /> Analytics</h1>
          <p className="page-subtitle">Live insights across programs, schools, attendance and schedule.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Button size="sm" variant="outline" disabled={exporting} onClick={() => void exportReport('excel')}><Download className="w-3.5 h-3.5 mr-1" /> Export Excel</Button>
          <Button size="sm" disabled={exporting} onClick={() => void exportReport('pdf')}><FileText className="w-3.5 h-3.5 mr-1" /> Export PDF</Button>
        </div>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground flex items-center gap-1.5"><SchoolIcon className="w-3.5 h-3.5" /> Schools</div><div className="text-2xl font-bold mt-1">{overview.data?.schools ?? '—'}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground flex items-center gap-1.5"><GraduationCap className="w-3.5 h-3.5" /> Classes</div><div className="text-2xl font-bold mt-1">{overview.data?.classes ?? '—'}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Students</div><div className="text-2xl font-bold mt-1">{overview.data?.students ?? '—'}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground flex items-center gap-1.5"><TrendingUp className="w-3.5 h-3.5" /> Sessions</div><div className="text-2xl font-bold mt-1">{overview.data?.sessions ?? '—'}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground flex items-center gap-1.5"><Percent className="w-3.5 h-3.5" /> Overall Attendance</div><div className="text-2xl font-bold mt-1">{overview.data ? `${overallAttendance}%` : '—'}</div></CardContent></Card>
        </div>

        {overview.isError && <div role="alert" className="text-destructive text-sm">Overview could not refresh. <Button variant="outline" size="sm" onClick={() => void overview.refetch()}>Retry overview</Button></div>}

        <Tabs value={tab} onValueChange={value => { setTab(value as Tab); resetPages(); }}>
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="programs">Enrollment</TabsTrigger>
            <TabsTrigger value="schools">Schools</TabsTrigger>
            <TabsTrigger value="classes">Classes</TabsTrigger>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
            <TabsTrigger value="schedule">Schedule</TabsTrigger>
            <TabsTrigger value="media">Media</TabsTrigger>
          </TabsList>
        </Tabs>

        {tab !== 'schedule' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={search} onChange={e => { setSearch(e.target.value); resetPages(); }} placeholder={tab === 'programs' ? 'Search program or school…' : 'Search…'} className="pl-8 h-9" aria-label="Search" />
            </div>
            <Select value={sort} onValueChange={v => { setSort(v as Sort); resetPages(); }}>
              <SelectTrigger className="w-[160px] h-9" aria-label="Sort"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="high">Highest first</SelectItem>
                <SelectItem value="low">Lowest first</SelectItem>
                <SelectItem value="az">Name A–Z</SelectItem>
              </SelectContent>
            </Select>
            {tab === 'attendance' && (
              <Select value={band} onValueChange={v => { setBand(v as Band); resetPages(); }}>
                <SelectTrigger className="w-[170px] h-9" aria-label="Attendance range"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All rates</SelectItem>
                  <SelectItem value="good">Good (80%+)</SelectItem>
                  <SelectItem value="average">Average (60–79%)</SelectItem>
                  <SelectItem value="low">Low (below 60%)</SelectItem>
                </SelectContent>
              </Select>
            )}
            {filtersActive && <Button variant="ghost" size="sm" onClick={resetFilters}><X className="w-3.5 h-3.5 mr-1" /> Clear</Button>}
          </div>
        )}

        {lastUpdated && <p className="text-xs text-muted-foreground">Updated {lastUpdated.toLocaleTimeString()}{refreshing ? ' · Refreshing…' : ''}</p>}
        {section.isError && <div role="alert" className="text-destructive text-sm">This section could not refresh. <Button variant="outline" size="sm" onClick={() => void section.refetch()}>Retry section</Button></div>}
        {section.isPending && <p className="text-muted-foreground">Loading analytics…</p>}

        {section.data && <>
          {tab === 'classes' && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold flex items-center gap-2"><GraduationCap className="w-4 h-4" /> Class Session Progress</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead className="w-12">#</TableHead><TableHead>School</TableHead><TableHead>Class Name</TableHead><TableHead>Day</TableHead><TableHead className="text-right">Planned Sessions</TableHead><TableHead className="text-right">Sessions Conducted</TableHead><TableHead className="text-right">Sessions Left</TableHead><TableHead>Tentative last date</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {paged('progressClasses', progressClasses).map((r, i) => (
                      <TableRow key={r.id}>
                        <TableCell className="text-muted-foreground">{(pageOf('progressClasses') - 1) * REPORT_PAGE_SIZE + i + 1}</TableCell>
                        <TableCell>{r.school}</TableCell><TableCell className="font-medium">{r.className}</TableCell><TableCell>{r.day || '—'}</TableCell>
                        <TableCell className="text-right">{r.planned || '—'}</TableCell><TableCell className="text-right">{r.conducted}</TableCell>
                        <TableCell className="text-right"><Badge variant="secondary">{r.remaining ?? '—'}</Badge></TableCell>
                        <TableCell className="whitespace-nowrap">{formatProgressDate(r.tentativeLastDate)}</TableCell>
                      </TableRow>
                    ))}
                    {progressClasses.length === 0 && empty(8, noMatch ?? 'No classes yet.')}
                  </TableBody>
                </Table>
                {pagination('progressClasses', progressClasses.length)}
              </CardContent>
            </Card>
          )}
          {tab === 'media' && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold flex items-center gap-2"><Images className="w-4 h-4" /> Media Uploaded per Class</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead className="w-12">#</TableHead><TableHead>School</TableHead><TableHead>Class Name</TableHead><TableHead>Day / Timing</TableHead><TableHead>Instructors</TableHead><TableHead>Venue</TableHead><TableHead className="text-right">Sessions</TableHead><TableHead className="text-right">Total Media</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {paged('mediaClasses', mediaClasses).map((r, i) => (
                      <TableRow key={r.id}>
                        <TableCell className="text-muted-foreground">{(pageOf('mediaClasses') - 1) * REPORT_PAGE_SIZE + i + 1}</TableCell>
                        <TableCell>{r.school}</TableCell><TableCell className="font-medium">{r.className}</TableCell>
                        <TableCell>{[r.day, r.timing].filter(Boolean).join(' · ') || '—'}</TableCell>
                        <TableCell>{r.instructors || '—'}</TableCell><TableCell>{r.venue || '—'}</TableCell>
                        <TableCell className="text-right">{r.sessions}</TableCell>
                        <TableCell className="text-right"><Badge variant="secondary">{r.count}</Badge></TableCell>
                      </TableRow>
                    ))}
                    {mediaClasses.length === 0 && empty(8, noMatch ?? 'No classes yet.')}
                  </TableBody>
                </Table>
                {pagination('mediaClasses', mediaClasses.length)}
              </CardContent>
            </Card>
          )}
          {tab === 'programs' && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold flex items-center gap-2"><Users className="w-4 h-4" /> Total Kids Enrolled per Program</CardTitle></CardHeader>
              <CardContent>
                <div className="grid min-w-0 lg:grid-cols-2 gap-6">
                  <div className="min-w-0">
                    <Table>
                      <TableHeader><TableRow><TableHead className="w-12">#</TableHead><TableHead>Program Name</TableHead><TableHead className="text-right">Total Kids</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {paged('kidsByProgram', kidsByProgram).map((r, i) => (
                          <TableRow key={r.program_name}>
                            <TableCell className="text-muted-foreground">{(pageOf('kidsByProgram') - 1) * REPORT_PAGE_SIZE + i + 1}</TableCell>
                            <TableCell className="font-medium">{r.program_name}</TableCell>
                            <TableCell className="text-right"><Badge variant="secondary">{r.count}</Badge></TableCell>
                          </TableRow>
                        ))}
                        {kidsByProgram.length === 0 && empty(3, noMatch ?? 'No students yet.')}
                      </TableBody>
                    </Table>
                    {pagination('kidsByProgram', kidsByProgram.length)}
                  </div>
                  <div className="h-[320px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={kidsByProgram} dataKey="count" nameKey="program_name" outerRadius={110}>
                          {kidsByProgram.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {tab === 'schools' && <>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold flex items-center gap-2"><SchoolIcon className="w-4 h-4" /> Kids Enrolled per School</CardTitle></CardHeader>
              <CardContent>
                <div className="grid min-w-0 lg:grid-cols-2 gap-6">
                  <div className="min-w-0">
                    <Table>
                      <TableHeader><TableRow><TableHead className="w-12">#</TableHead><TableHead>School</TableHead><TableHead className="text-right">Total Kids</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {paged('kidsBySchool', kidsBySchool).map((r, i) => (
                          <TableRow key={r.id}>
                            <TableCell className="text-muted-foreground">{(pageOf('kidsBySchool') - 1) * REPORT_PAGE_SIZE + i + 1}</TableCell>
                            <TableCell className="font-medium">{r.school_name}</TableCell>
                            <TableCell className="text-right"><Badge variant="secondary">{r.count}</Badge></TableCell>
                          </TableRow>
                        ))}
                        {kidsBySchool.length === 0 && empty(3, noMatch ?? 'No students yet.')}
                      </TableBody>
                    </Table>
                    {pagination('kidsBySchool', kidsBySchool.length)}
                  </div>
                  <div className="h-[320px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={paged('kidsBySchool', kidsBySchool)}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="school_name" tick={{ fontSize: 11 }} angle={-25} textAnchor="end" height={80} interval={0} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="hsl(var(--primary))" name="Students" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold flex items-center gap-2"><GraduationCap className="w-4 h-4" /> Classes per School</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead className="w-12">#</TableHead><TableHead>School</TableHead><TableHead className="text-right">Classes</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {paged('classesBySchool', classesBySchool).map((r, i) => (
                      <TableRow key={r.id}>
                        <TableCell className="text-muted-foreground">{(pageOf('classesBySchool') - 1) * REPORT_PAGE_SIZE + i + 1}</TableCell>
                        <TableCell className="font-medium">{r.school}</TableCell>
                        <TableCell className="text-right"><Badge variant="secondary">{r.count}</Badge></TableCell>
                      </TableRow>
                    ))}
                    {classesBySchool.length === 0 && empty(3, noMatch ?? 'No classes yet.')}
                  </TableBody>
                </Table>
                {pagination('classesBySchool', classesBySchool.length)}
              </CardContent>
            </Card>
          </>}

          {tab === 'attendance' && <>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold flex items-center gap-2"><TrendingUp className="w-4 h-4" /> Attendance Percentage by Program</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>Program</TableHead><TableHead className="text-right">Students</TableHead><TableHead className="text-right">Attendance Records</TableHead><TableHead className="text-right">Attendance %</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {paged('attendanceByProgram', attendanceByProgram).map(r => (
                      <TableRow key={r.program}>
                        <TableCell className="font-medium">{r.program}</TableCell>
                        <TableCell className="text-right">{r.students}</TableCell>
                        <TableCell className="text-right">{r.records}</TableCell>
                        <TableCell className="text-right"><Badge variant={rateBadge(r.rate)}>{r.rate}%</Badge></TableCell>
                      </TableRow>
                    ))}
                    {attendanceByProgram.length === 0 && empty(4, noMatch ?? 'No attendance data.')}
                  </TableBody>
                </Table>
                {pagination('attendanceByProgram', attendanceByProgram.length)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold flex items-center gap-2"><Percent className="w-4 h-4" /> Attendance Percentage by School</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>School</TableHead><TableHead className="text-right">Programs / Classes</TableHead><TableHead className="text-right">Students</TableHead><TableHead className="text-right">Attendance Records</TableHead><TableHead className="text-right">Attendance %</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {paged('attendanceBySchool', attendanceBySchool).map(r => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{r.school}</TableCell>
                        <TableCell className="text-right">{r.programs}</TableCell>
                        <TableCell className="text-right">{r.students}</TableCell>
                        <TableCell className="text-right">{r.records}</TableCell>
                        <TableCell className="text-right"><Badge variant={rateBadge(r.rate)}>{r.rate}%</Badge></TableCell>
                      </TableRow>
                    ))}
                    {attendanceBySchool.length === 0 && empty(5, noMatch ?? 'No attendance data.')}
                  </TableBody>
                </Table>
                {pagination('attendanceBySchool', attendanceBySchool.length)}
              </CardContent>
            </Card>
          </>}

          {tab === 'schedule' && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold flex items-center gap-2"><CalendarDays className="w-4 h-4" /> Day-wise Class Load</CardTitle></CardHeader>
              <CardContent>
                <div className="grid min-w-0 lg:grid-cols-2 gap-6">
                  <Table>
                    <TableHeader><TableRow><TableHead>Day</TableHead><TableHead className="text-right">Classes</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {classesByDay.map(r => (
                        <TableRow key={r.day}><TableCell className="font-medium">{r.day}</TableCell><TableCell className="text-right"><Badge variant="secondary">{r.count}</Badge></TableCell></TableRow>
                      ))}
                      {classesByDay.length === 0 && empty(2, 'No scheduled classes.')}
                    </TableBody>
                  </Table>
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={classesByDay}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="hsl(var(--accent))" name="Classes" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </>}
      </div>
    </DashboardLayout>
  );
};

export default Analytics;
