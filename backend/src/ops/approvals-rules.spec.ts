import { cairoClock, digestDue, digestLines, isOverdue, shouldAutoHide } from './approvals-rules';

describe('approvals rules', () => {
  it('auto-hides only when switched on and the threshold is reached', () => {
    expect(shouldAutoHide(0, 10)).toBe(false);
    expect(shouldAutoHide(3, 2)).toBe(false);
    expect(shouldAutoHide(3, 3)).toBe(true);
  });
  it('flags queues past the deadline', () => {
    expect(isOverdue(null, 24)).toBe(false);
    expect(isOverdue(23, 24)).toBe(false);
    expect(isOverdue(24, 24)).toBe(true);
  });
  it('reads the Cairo clock', () => {
    // 07:30 UTC in December = 09:30 Cairo (UTC+2)
    expect(cairoClock(new Date('2026-12-10T07:30:00Z'))).toEqual({ day: '2026-12-10', hour: 9 });
    // 22:30 UTC = 00:30 next day in Cairo
    expect(cairoClock(new Date('2026-12-10T22:30:00Z'))).toEqual({ day: '2026-12-11', hour: 0 });
  });
  it('sends the digest once a day after the hour and only with pending work', () => {
    const at = new Date('2026-12-10T07:30:00Z'); // 09:30 Cairo
    expect(digestDue(at, 9, false, 3)).toBe(true);
    expect(digestDue(at, 10, false, 3)).toBe(false);
    expect(digestDue(at, 9, true, 3)).toBe(false);
    expect(digestDue(at, 9, false, 0)).toBe(false);
  });
  it('lists overdue queues first', () => {
    const text = digestLines([
      { label: 'A', count: 2, overdue: false },
      { label: 'B', count: 1, overdue: true },
      { label: 'C', count: 0, overdue: true },
    ]);
    expect(text).toBe('⚠️ B: 1\nA: 2');
  });
});
