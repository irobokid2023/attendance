import { describe, expect, it } from 'vitest';
import { buildMediaSummary, type MediaClass } from '../../supabase/functions/media-summary/summary';

const base: MediaClass = { id: 'class-a', name: 'Lego Robotics - Ev3', grade: 'VII', div: 'G', school_id: 'school-a', day: 'Tuesday', timing: '9:00 AM', instructor_names: 'Teacher A', venue: 'Lab', num_sessions: 20 };
describe('class media totals', () => {
  it('includes every class even when no media has been uploaded', () => {
    const result = buildMediaSummary([base, { ...base, id: 'class-b', div: 'H' }], [{ id: 'school-a', name: 'School A' }], []);
    expect(result.map(r => [r.id, r.count])).toEqual([['class-a', 0], ['class-b', 0]]);
  });
  it('matches school and full class name without mixing divisions or schools', () => {
    const result = buildMediaSummary([base, { ...base, id: 'class-b', div: 'H' }, { ...base, id: 'class-c', school_id: 'school-b' }], [{ id: 'school-a', name: 'School A' }, { id: 'school-b', name: 'School B' }], [
      { school: 'School A', className: 'Lego Robotics - Ev3 - VII - G', count: 7 },
      { school: 'School A', className: 'Lego Robotics - Ev3 - VII - H', count: 3 },
      { school: 'School B', className: 'Lego Robotics - Ev3 - VII - G', count: 2 },
    ]);
    expect(result.map(r => r.count)).toEqual([7, 3, 2]);
  });
  it('sums matching Drive folders and preserves class information', () => {
    const result = buildMediaSummary([base], [{ id: 'school-a', name: 'School A' }], [
      { school: 'School A', className: 'Lego Robotics - Ev3 - VII - G', count: 2 },
      { school: 'School A', className: 'Lego Robotics - Ev3 - VII - G', count: 5 },
    ]);
    expect(result[0]).toEqual({ id: 'class-a', school: 'School A', className: 'Lego Robotics - Ev3 - VII - G', day: 'Tuesday', timing: '9:00 AM', instructors: 'Teacher A', venue: 'Lab', sessions: 20, count: 7 });
  });
});