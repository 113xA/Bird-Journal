import { type DuplicateCandidate, isDuplicate } from './duplicates';

const base: DuplicateCandidate = {
  speciesId: 'pica_pica',
  observedAt: '2026-05-01T08:00:00+02:00',
  lat: 48.85,
  lon: 2.35,
  origin: 'app',
  externalId: null,
};

describe('isDuplicate', () => {
  it('matches same species, day and place within 1 km', () => {
    expect(
      isDuplicate(base, { ...base, observedAt: '2026-05-01T18:00:00+02:00', lat: 48.855 }),
    ).toBe(true);
  });
  it('rejects another day, another species or more than 1 km', () => {
    expect(isDuplicate(base, { ...base, observedAt: '2026-05-02T08:00:00+02:00' })).toBe(false);
    expect(isDuplicate(base, { ...base, speciesId: 'corvus_corone' })).toBe(false);
    expect(isDuplicate(base, { ...base, lat: 48.87 })).toBe(false);
  });
  it('matches the same external id from the same origin', () => {
    const a = { ...base, origin: 'ebird', externalId: 'S1' };
    expect(isDuplicate(a, { ...a, speciesId: 'other', observedAt: '2020-01-01' })).toBe(true);
    expect(isDuplicate(a, { ...a, origin: 'faune_france', speciesId: 'x' })).toBe(false);
  });
  it('keeps two records the same service numbers differently', () => {
    const a = { ...base, origin: 'ebird', externalId: 'S1' };
    expect(isDuplicate(a, { ...a, externalId: 'S2' })).toBe(false);
  });
  it('treats a missing position as same place', () => {
    expect(isDuplicate(base, { ...base, lat: null, lon: null })).toBe(true);
  });
});
