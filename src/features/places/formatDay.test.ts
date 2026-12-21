import { formatDay } from './formatDay';

describe('formatDay', () => {
  test('an undated sighting gets an unknown-date text, never a made-up date', () => {
    expect(formatDay('', 'fr')).toBe('Date inconnue');
    expect(formatDay('', 'fr-FR')).toBe('Date inconnue');
    expect(formatDay('', 'en')).toBe('Unknown date');
  });

  test('a dated sighting still gets its date', () => {
    expect(formatDay('2026-05-12T08:00+02:00', 'fr')).toContain('2026');
    expect(formatDay('2026-05-12T08:00+02:00', 'fr')).toContain('12');
  });
});
