import type { PlacedSighting } from '../catalog/progress';
import { goalProgress, parseTarget } from './goals';

const lookup = (id: string) => ({ rank: 'species', parentId: null, id });
const base = {
  certainty: 'certain' as const,
  isEscape: false,
  deletedAt: null,
  continentId: 'europe',
  countryId: 'BE',
  admin1Id: 'BE-WLG',
  admin2Id: null,
};
const sightings: PlacedSighting[] = [
  { ...base, id: '1', taxonId: 'a', observedAt: '2026-01-01T08:00' },
  {
    ...base,
    id: '2',
    taxonId: 'b',
    observedAt: '2026-02-01T08:00',
    countryId: 'FR',
    admin1Id: null,
  },
  { ...base, id: '3', taxonId: 'a', observedAt: '2025-02-01T08:00' },
  { ...base, id: '4', taxonId: 'c', observedAt: '2026-03-01T08:00', certainty: 'possible' },
];

describe('goalProgress', () => {
  it('counts species by year and region', () => {
    expect(
      goalProgress({ id: 'g', target: 2, year: 2026, regionId: null }, sightings, lookup),
    ).toMatchObject({
      species: 2,
      fraction: 1,
      done: true,
    });
    expect(
      goalProgress({ id: 'g', target: 4, year: null, regionId: 'BE-WLG' }, sightings, lookup),
    ).toMatchObject({
      species: 1,
      fraction: 0.25,
      done: false,
    });
    expect(
      goalProgress({ id: 'g', target: 10, year: null, regionId: 'europe' }, sightings, lookup)
        .species,
    ).toBe(2);
  });
});

describe('parseTarget', () => {
  it('accepts whole numbers 1–20000 only', () => {
    expect(parseTarget(' 300 ')).toBe(300);
    for (const bad of ['', '0', '-5', '1.5', 'abc', '20001']) expect(parseTarget(bad)).toBeNull();
  });
});
