import type { TaxonLookup } from '../lifelist/lifelist';
import {
  type PlacedSighting,
  progress,
  seenPairs,
  speciesSeenByRegion,
  speciesSeenIn,
} from './progress';

const lookup: TaxonLookup = (id) => ({ rank: 'species', parentId: null, id }) as never;
const s = (
  id: string,
  taxonId: string,
  at: string,
  countryId: string | null,
  admin1Id: string | null = null,
): PlacedSighting => ({
  id,
  taxonId,
  observedAt: at,
  certainty: 'certain',
  isEscape: false,
  deletedAt: null,
  continentId: countryId ? 'C-EU' : null,
  countryId,
  admin1Id,
  admin2Id: null,
});

const all = [
  s('1', 'a', '2025-05-01', 'FR', 'R-IDF'),
  s('2', 'b', '2026-05-01', 'FR'),
  s('3', 'c', '2026-05-01', 'KZ'),
  s('4', 'd', '2026-05-01', null),
];
const wp = new Set(['FR', 'MA']);

describe('speciesSeenIn', () => {
  it('filters by region level, year and the virtual WP region', () => {
    expect([...speciesSeenIn(all, 'FR', null, lookup, wp)].sort()).toEqual(['a', 'b']);
    expect([...speciesSeenIn(all, 'R-IDF', null, lookup, wp)]).toEqual(['a']);
    expect([...speciesSeenIn(all, 'FR', 2026, lookup, wp)]).toEqual(['b']);
    expect([...speciesSeenIn(all, 'WP', null, lookup, wp)].sort()).toEqual(['a', 'b']);
    expect(speciesSeenIn(all, null, null, lookup, wp).size).toBe(4);
  });
});

describe('speciesSeenByRegion / seenPairs', () => {
  it('collects species per region and flattens to region-taxon pairs', () => {
    const by = speciesSeenByRegion(all, ['FR', 'R-IDF', 'MA'], null, lookup, wp);
    expect([...(by.get('FR') ?? [])].sort()).toEqual(['a', 'b']);
    expect([...(by.get('R-IDF') ?? [])]).toEqual(['a']);
    expect(by.get('MA')?.size).toBe(0);
    expect(seenPairs(by).sort()).toEqual([
      ['FR', 'a'],
      ['FR', 'b'],
      ['R-IDF', 'a'],
    ]);
  });
});

describe('progress', () => {
  const checklist = [
    { taxonId: 'a', status: 'resident', scarcity: 0.1 },
    { taxonId: 'b', status: 'vagrant', scarcity: 0.9 },
    { taxonId: 'x', status: 'breeder', scarcity: 0.2 },
  ];
  it('excludes vagrants unless asked and lists extras', () => {
    expect(progress(checklist, new Set(['a', 'b']), false)).toEqual({
      seen: ['a'],
      missing: ['x'],
      total: 2,
      extra: ['b'],
    });
    expect(progress(checklist, new Set(['a', 'b']), true)).toMatchObject({
      seen: ['a', 'b'],
      total: 3,
      extra: [],
    });
  });
});
