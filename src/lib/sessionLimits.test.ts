import { describe, expect, it } from 'vitest';
import { exceedsSessionLimit, schoolsExceedingSessionLimits } from './sessionLimits';

describe('class session limits', () => {
  it('flags only conducted sessions strictly above the entered total', () => {
    expect(exceedsSessionLimit(11, 10)).toBe(true);
    expect(exceedsSessionLimit(10, 10)).toBe(false);
    expect(exceedsSessionLimit(9, 10)).toBe(false);
    expect(exceedsSessionLimit(undefined, 10)).toBe(false);
    expect(exceedsSessionLimit(1, 0)).toBe(true);
    expect(exceedsSessionLimit(0, 0)).toBe(false);
  });

  it('flags a school if any class exceeds its limit even when the school total is below plan', () => {
    const classes = [
      { id: 'over', school_id: 'school-a', num_sessions: 10 },
      { id: 'under', school_id: 'school-a', num_sessions: 20 },
      { id: 'equal', school_id: 'school-b', num_sessions: 10 },
      { id: 'unmarked', school_id: 'school-c', num_sessions: 10 },
    ];
    expect([...schoolsExceedingSessionLimits(classes, { over: 11, under: 2, equal: 10 })]).toEqual(['school-a']);
  });
});