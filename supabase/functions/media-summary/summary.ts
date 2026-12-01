export type MediaClass = {
  id: string; name: string; grade: string | null; div: string | null;
  school_id: string; day: string | null; timing: string | null;
  instructor_names: string | null; venue: string | null; num_sessions: number | null;
};
export type MediaSchool = { id: string; name: string };
export type FolderTotal = { school: string; className: string; count: number };

export function buildMediaSummary(classes: MediaClass[], schools: MediaSchool[], totals: FolderTotal[]) {
  const schoolNames = new Map(schools.map(s => [s.id, s.name]));
  const counts = new Map<string, number>();
  for (const total of totals) {
    const key = JSON.stringify([total.school, total.className]);
    counts.set(key, (counts.get(key) ?? 0) + total.count);
  }
  return classes.map(c => {
    const school = schoolNames.get(c.school_id) ?? 'Unknown School';
    const className = [c.name, c.grade, c.div].filter(Boolean).join(' - ');
    return {
      id: c.id, school, className, day: c.day ?? '', timing: c.timing ?? '',
      instructors: c.instructor_names ?? '', venue: c.venue ?? '', sessions: c.num_sessions ?? 0,
      count: counts.get(JSON.stringify([school, className])) ?? 0,
    };
  });
}