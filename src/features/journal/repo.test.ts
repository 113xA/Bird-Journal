import { localIso } from './repo';

jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));

describe('localIso', () => {
  it('keeps the local wall time and offset', () => {
    const d = new Date('2026-05-01T06:12:00Z');
    const iso = localIso(d);
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
    expect(new Date(iso).getTime()).toBe(d.getTime());
  });
});
