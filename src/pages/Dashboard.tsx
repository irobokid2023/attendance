import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { dashboardRate, fetchDashboard, REPORT_STALE_MS } from '@/lib/reporting';
import { useReportingRefresh } from '@/hooks/useReportingRefresh';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import DashboardLayout from '@/components/DashboardLayout';
import OnboardingTour from '@/components/OnboardingTour';
import WelcomeBanner from '@/components/WelcomeBanner';
import StatCard from '@/components/StatCard';
import { School, BookOpen, Users, TrendingUp, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { format, parseISO } from 'date-fns';
import { getSchoolColor } from '@/lib/colorCoding';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';


const Dashboard = () => {
  const { role, user } = useAuth();
  const isAdmin = role === 'admin';
  const [today, setToday] = useState(() => new Date().toISOString().split('T')[0]);
  // Update the cache date at midnight and immediately on foregrounding.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      const now = new Date();
      setToday(now.toISOString().split('T')[0]);
      timer = setTimeout(update, Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime() + 50);
    };
    update();
    window.addEventListener('focus', update);
    return () => { clearTimeout(timer); window.removeEventListener('focus', update); };
  }, []);
  const summary = useQuery({ queryKey: ['reporting', user?.id, 'dashboard', 'summary', today], queryFn: ({ signal }) => fetchDashboard(today, signal), enabled: Boolean(user), staleTime: REPORT_STALE_MS, retry: false });
  const stats = summary.data;
  const holidays = useQuery({
    queryKey: ['reporting', user?.id, 'dashboard', 'holidays', today], enabled: Boolean(user), staleTime: REPORT_STALE_MS, retry: false,
    queryFn: async ({ signal }) => {
      const in30 = new Date(new Date(`${today}T00:00:00Z`).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      // Include holidays whose range overlaps today..today+30, not only those starting in-range.
      const { data, error } = await supabase
        .from('holidays')
        .select('*, schools(name)')
        .lte('date', in30)
        .or(`end_date.gte.${today},and(end_date.is.null,date.gte.${today})`)
        .order('date')
        .abortSignal(signal);
      if (error) throw error;
      return data ?? [];
    },
  });
  const upcomingHolidays = holidays.data ?? [];
  useReportingRefresh(user?.id, 'dashboard');
  const attendanceRate = stats ? dashboardRate(stats.todayPresent, stats.todayAbsent) : 0;
  const totalToday = stats ? stats.todayPresent + stats.todayAbsent : 0;

  const holidayRef = useRef<HTMLDivElement>(null);
  const [holidayScroll, setHolidayScroll] = useState({ canLeft: false, canRight: false });

  const updateHolidayScroll = () => {
    const el = holidayRef.current;
    if (!el) return;
    setHolidayScroll({
      canLeft: el.scrollLeft > 0,
      canRight: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
    });
  };

  const scrollHolidays = (direction: 'left' | 'right') => {
    const el = holidayRef.current;
    if (!el) return;
    const scrollAmount = el.clientWidth - 16;
    el.scrollBy({ left: direction === 'left' ? -scrollAmount : scrollAmount, behavior: 'smooth' });
  };

  useEffect(() => {
    updateHolidayScroll();
  }, [upcomingHolidays]);


  return (
    <DashboardLayout>
      <OnboardingTour />
      <WelcomeBanner />
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">Overview of your institute's attendance</p>
      </div>

      {/* Top Stats — schools/classes/students hidden for non-admin */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-1 max-w-sm'} gap-4 mb-8`}>
        {isAdmin && <StatCard title="Schools" value={stats?.schools ?? '—'} icon={School} variant="primary" />}
        {isAdmin && <StatCard title="Classes" value={stats?.classes ?? '—'} icon={BookOpen} variant="accent" />}
        {isAdmin && <StatCard title="Students" value={stats?.students ?? '—'} icon={Users} variant="success" />}
        <StatCard title="Attendance Rate" value={stats ? `${attendanceRate}%` : '—'} icon={TrendingUp} variant="warning" />
      </div>
      {summary.isError && <div role="alert" className="mb-4 text-sm text-destructive">Attendance totals could not refresh. <Button variant="outline" size="sm" onClick={() => void summary.refetch()}>Retry totals</Button></div>}
      {summary.dataUpdatedAt > 0 && <p className="mb-4 text-xs text-muted-foreground">Updated {new Date(summary.dataUpdatedAt).toLocaleTimeString()}{summary.isFetching ? ' · Refreshing…' : ''}</p>}
      {holidays.isError && <div role="alert" className="mb-4 text-sm text-destructive">Holidays could not refresh. <Button variant="outline" size="sm" onClick={() => void holidays.refetch()}>Retry holidays</Button></div>}

      {/* Upcoming Holidays */}
      <Card className="animate-fade-in mb-8 shadow-sm">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
            <CalendarDays className="w-4 h-4 text-primary" /> Upcoming Holidays
            <span className="text-xs font-normal text-muted-foreground ml-1">(next 30 days)</span>
          </CardTitle>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => scrollHolidays('left')}
              disabled={!holidayScroll.canLeft}
              aria-label="Previous holidays"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => scrollHolidays('right')}
              disabled={!holidayScroll.canRight}
              aria-label="Next holidays"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {upcomingHolidays.length > 0 ? (
            <div
              ref={holidayRef}
              onScroll={updateHolidayScroll}
              className="grid grid-rows-2 grid-flow-col gap-2 auto-cols-[minmax(200px,1fr)] overflow-x-auto pb-2 scroll-smooth"
            >
              {upcomingHolidays.map(h => {
                const start = parseISO(h.date);
                const end = h.end_date ? parseISO(h.end_date) : start;
                const isRange = h.end_date && h.end_date !== h.date;
                const color = getSchoolColor(String(h.id));
                return (
                  <div key={h.id} className={cn('flex items-start gap-2 p-2 rounded-md border transition-colors w-full', color.bg, color.border)}>
                    <div className={cn('text-center min-w-[40px] rounded-md p-1.5 bg-background/60', color.text)}>
                      <p className="text-[9px] font-semibold uppercase tracking-wide">{format(start, 'MMM')}</p>
                      <p className="text-base font-bold leading-tight">{format(start, 'dd')}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-foreground text-xs leading-tight truncate">{h.name}</p>
                      <p className="text-[10px] text-muted-foreground leading-tight">
                        {isRange ? `${format(start, 'dd MMM')} – ${format(end, 'dd MMM yyyy')}` : format(start, 'dd MMM yyyy')}
                      </p>
                      <Badge
                        variant="outline"
                        className="text-[9px] mt-0.5 font-normal bg-background/60 px-1.5 py-0.5 h-auto max-w-full w-fit inline-flex items-center whitespace-normal break-words leading-tight text-left"
                      >
                        {(h as any).schools?.name}
                      </Badge>
                      {h.description && <p className="text-[10px] text-muted-foreground leading-tight truncate">{h.description}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-8">No holidays in the next 30 days</p>
          )}
        </CardContent>
      </Card>


    </DashboardLayout>
  );
};

export default Dashboard;

