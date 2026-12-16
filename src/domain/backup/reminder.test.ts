import { backupDue } from './reminder';

const now = new Date('2026-12-16T12:00:00.000Z');

describe('backupDue', () => {
  it('stays quiet with no sightings', () => {
    expect(backupDue(undefined, undefined, now)).toBe(false);
  });

  it('asks when sightings were never exported', () => {
    expect(backupDue(undefined, '2026-12-16T10:00:00.000Z', now)).toBe(true);
  });

  it('stays quiet when the last export covers every change', () => {
    expect(backupDue('2026-01-01T00:00:00.000Z', '2025-12-31T00:00:00.000Z', now)).toBe(false);
  });

  it('asks only after 30 days with newer changes', () => {
    expect(backupDue('2026-12-10T00:00:00.000Z', '2026-12-15T00:00:00.000Z', now)).toBe(false);
    expect(backupDue('2026-11-01T00:00:00.000Z', '2026-12-15T00:00:00.000Z', now)).toBe(true);
  });
});
