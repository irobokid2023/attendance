import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Trash2, Plus, Save } from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllPaginated, fetchAttendanceSessionStats } from '@/lib/fetchAllAttendance';
import { computeLastSessionDate } from '@/lib/lastSessionDate';
import { logActivity } from '@/lib/activityLogger';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const toTitle = (s: string) => s.trim().replace(/\s+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmt = (iso: string | null) => {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};
type Edit = { day: string; num_sessions: string };

export default function SessionPlanner() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const schoolId = params.get('school') ?? '';
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [hName, setHName] = useState('');
  const [hFrom, setHFrom] = useState('');
  const [hTo, setHTo] = useState('');

  const schools = useQuery({
    queryKey: ['planner-schools'],
    queryFn: () => fetchAllPaginated<{ id: string; name: string }>(() => supabase.from('schools').select('id, name').order('name')),
  });
  const classes = useQuery({
    queryKey: ['planner-classes', schoolId], enabled: !!schoolId,
    queryFn: () => fetchAllPaginated<any>(() => supabase.from('classes').select('id, name, grade, div, day, num_sessions, school_id').eq('school_id', schoolId).order('name')),
  });
  const holidays = useQuery({
    queryKey: ['planner-holidays', schoolId], enabled: !!schoolId,
    queryFn: async () => {
      const { data, error } = await supabase.from('holidays').select('id, name, date, end_date').eq('school_id', schoolId).order('date');
      if (error) throw error; return data ?? [];
    },
  });
  const stats = useQuery({ queryKey: ['planner-stats'], queryFn: fetchAttendanceSessionStats, staleTime: 60_000 });

  const today = todayIso();
  const rows = useMemo(() => (classes.data ?? []).map((c) => {
    const e = edits[c.id] ?? { day: c.day ?? '', num_sessions: c.num_sessions != null ? String(c.num_sessions) : '' };
    const conducted = stats.data?.counts[c.id] ?? 0;
    const planned = e.num_sessions ? Number(e.num_sessions) : null;
    const last = computeLastSessionDate({ planned, conducted, lastAttendance: stats.data?.lastDates[c.id], day: e.day || null, holidays: holidays.data ?? [], today });
    const dirty = e.day !== (c.day ?? '') || e.num_sessions !== (c.num_sessions != null ? String(c.num_sessions) : '');
    return { c, e, conducted, planned, last, dirty };
  }), [classes.data, edits, stats.data, holidays.data, today]);

  const setEdit = (id: string, base: Edit, patch: Partial<Edit>) => setEdits((p) => ({ ...p, [id]: { ...(p[id] ?? base), ...patch } }));

  const saveRow = async (id: string, name: string, e: Edit) => {
    const n = e.num_sessions === '' ? null : Number(e.num_sessions);
    if (n != null && (!Number.isInteger(n) || n < 0)) { toast.error('Sessions must be a whole number'); return; }
    setSaving(id);
    const { error } = await supabase.from('classes').update({ day: e.day || null, num_sessions: n }).eq('id', id);
    setSaving(null);
    if (error) { toast.error('Could not save: ' + error.message); return; }
    logActivity({ action: 'updated', section: 'classes', description: `Updated schedule for ${name}`, metadata: { day: e.day, num_sessions: n } });
    setEdits((p) => { const { [id]: _, ...rest } = p; return rest; });
    await qc.invalidateQueries({ queryKey: ['planner-classes', schoolId] });
    toast.success('Saved');
  };

  const addHoliday = async () => {
    const name = toTitle(hName);
    if (!name || !hFrom) { toast.error('Enter a holiday name and start date'); return; }
    if (hTo && hTo < hFrom) { toast.error('End date must be after start date'); return; }
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from('holidays').insert({ school_id: schoolId, name, date: hFrom, end_date: hTo || null, created_by: u.user?.id });
    if (error) { toast.error('Could not add holiday: ' + error.message); return; }
    logActivity({ action: 'created', section: 'holidays', description: `Added holiday ${name}` });
    setHName(''); setHFrom(''); setHTo('');
    qc.invalidateQueries({ queryKey: ['planner-holidays', schoolId] });
  };
  const deleteHoliday = async (id: string, name: string) => {
    const { error } = await supabase.from('holidays').delete().eq('id', id);
    if (error) { toast.error('Could not delete: ' + error.message); return; }
    logActivity({ action: 'deleted', section: 'holidays', description: `Deleted holiday ${name}` });
    qc.invalidateQueries({ queryKey: ['planner-holidays', schoolId] });
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Session Planner</h1>
          <p className="text-sm text-muted-foreground">Set each class's day and session count, and the school's holidays. The Tentative last date updates as you edit.</p>
        </div>
        <Select value={schoolId} onValueChange={(v) => { setEdits({}); setParams({ school: v }); }}>
          <SelectTrigger className="w-full sm:w-80" aria-label="School"><SelectValue placeholder="Select a school" /></SelectTrigger>
          <SelectContent>{(schools.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
        </Select>

        {schoolId && (
          <>
            <Card>
              <CardHeader><CardTitle className="text-lg">Classes</CardTitle><p className="text-sm text-muted-foreground">Edit the weekly day or total sessions in any row, then click Save. The tentative last date is worked out automatically from these, attendance marked and holidays below.</p></CardHeader>
              <CardContent className="overflow-x-auto">
                {classes.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : rows.length === 0 ? <p className="text-sm text-muted-foreground">No classes for this school.</p> : (
                  <Table>
                    <TableHeader><TableRow>
                      <TableHead>Class</TableHead><TableHead>Weekly day</TableHead><TableHead>Total sessions</TableHead>
                      <TableHead>Conducted</TableHead><TableHead>Left</TableHead><TableHead>Tentative last date</TableHead><TableHead />
                    </TableRow></TableHeader>
                    <TableBody>
                      {rows.map(({ c, e, conducted, planned, last, dirty }) => {
                        const base = { day: c.day ?? '', num_sessions: c.num_sessions != null ? String(c.num_sessions) : '' };
                        return (
                          <TableRow key={c.id}>
                            <TableCell className="font-medium">{[c.name, c.grade, c.div].filter(Boolean).join(' - ')}</TableCell>
                            <TableCell>
                              <Select value={e.day || undefined} onValueChange={(v) => setEdit(c.id, base, { day: v })}>
                                <SelectTrigger className="w-36"><SelectValue placeholder="Pick day" /></SelectTrigger>
                                <SelectContent>{DAYS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell><Input type="number" min={0} className="w-24" value={e.num_sessions} onChange={(ev) => setEdit(c.id, base, { num_sessions: ev.target.value })} /></TableCell>
                            <TableCell>{stats.isLoading ? '…' : conducted}</TableCell>
                            <TableCell>{planned ? Math.max(planned - conducted, 0) : '—'}</TableCell>
                            <TableCell className="whitespace-nowrap font-medium">{stats.isLoading ? '…' : fmt(last)}</TableCell>
                            <TableCell>
                              <Button size="sm" variant={dirty ? 'default' : 'outline'} disabled={saving === c.id} onClick={() => dirty ? saveRow(c.id, c.name, e) : toast.info('Change the weekly day or total sessions first, then click Save')}>
                                <Save className="h-4 w-4 mr-1" />{saving === c.id ? 'Saving' : 'Save'}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-lg">School holidays</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto] items-end">
                  <Input placeholder="Holiday name" value={hName} onChange={(e) => setHName(e.target.value)} aria-label="Holiday name" />
                  <Input type="date" value={hFrom} onChange={(e) => setHFrom(e.target.value)} aria-label="From date" />
                  <Input type="date" value={hTo} onChange={(e) => setHTo(e.target.value)} aria-label="To date" />
                  <Button onClick={addHoliday}><Plus className="h-4 w-4 mr-1" />Add holiday</Button>
                </div>
                {(holidays.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No holidays marked.</p> : (
                  <ul className="divide-y">
                    {holidays.data!.map((h) => (
                      <li key={h.id} className="flex items-center justify-between py-2 text-sm">
                        <span><span className="font-medium">{h.name}</span> · {fmt(h.date)}{h.end_date && h.end_date !== h.date ? ` – ${fmt(h.end_date)}` : ''}</span>
                        <Button variant="ghost" size="icon" aria-label={`Delete ${h.name}`} onClick={() => deleteHoliday(h.id, h.name)}><Trash2 className="h-4 w-4" /></Button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
