import { editedAt, wallClock } from './editedAt';

describe('editedAt', () => {
  const at = '2026-05-01T08:12:33+09:00';
  it('keeps the stored value when date and time are untouched', () => {
    expect(editedAt(at, wallClock(at))).toBe(at);
    expect(editedAt('2026-05-01', wallClock('2026-05-01'))).toBe('2026-05-01');
  });
  it('does not invent a time when only the day of a bare date changes', () => {
    expect(editedAt('2026-05-01', new Date(2026, 4, 3, 12, 0))).toBe('2026-05-03');
  });
  it('keeps the zone the sighting was made in', () => {
    expect(editedAt(at, new Date(2026, 4, 2, 7, 5))).toBe('2026-05-02T07:05:00+09:00');
    expect(editedAt('2026-05-01', new Date(2026, 4, 1, 7, 5))).toBe('2026-05-01T07:05:00');
  });
});
