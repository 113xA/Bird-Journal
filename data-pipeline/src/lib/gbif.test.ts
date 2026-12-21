import {
  buildNameIndex,
  matchGbifName,
  sumByTaxon,
  deriveStatus,
  relativePresence,
  scarcityByRank,
} from './gbif.ts';

describe('scarcityByRank', () => {
  it('maps the most recorded species to 0 and the least to 1, ties share a rank', () => {
    const s = scarcityByRank(
      new Map([
        ['a', 1000],
        ['b', 50],
        ['c', 50],
        ['d', 1],
      ]),
    );
    expect(s.get('a')).toBe(0);
    expect(s.get('b')).toBeCloseTo(1 / 3);
    expect(s.get('c')).toBeCloseTo(1 / 3);
    expect(s.get('d')).toBe(1);
  });
});

describe('relativePresence', () => {
  it('corrects for monthly effort and scales to the best month', () => {
    const species = [10, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const all = [100, 200, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100];
    expect(relativePresence(species, all).slice(0, 3)).toEqual([1, 0.5, 0]);
  });
});

describe('deriveStatus', () => {
  const flat = Array<number>(12).fill(1);
  const summerOnly = [0, 0, 0.2, 0.8, 1, 1, 1, 0.8, 0.3, 0, 0, 0];
  const winterOnly = [1, 1, 0.6, 0.1, 0, 0, 0, 0, 0, 0.3, 0.8, 1];
  const passage = [0, 0, 0.6, 1, 0.1, 0, 0, 0.2, 1, 0.5, 0, 0];

  it.each([
    ['resident', flat],
    ['breeder', summerOnly],
    ['winterer', winterOnly],
    ['migrant', passage],
  ])('%s', (status, presence) => {
    expect(deriveStatus(10_000, 1_000_000, presence)).toBe(status);
  });

  it('flags species with very few records as vagrants', () => {
    expect(deriveStatus(24, 1_000_000, flat)).toBe('vagrant');
    expect(deriveStatus(100, 54_000_000, flat)).toBe('vagrant');
    expect(deriveStatus(200, 54_000_000, flat)).toBe('resident');
  });

  it('expects fewer records where few people report birds', () => {
    expect(deriveStatus(5, 60_000, flat)).toBe('present');
    expect(deriveStatus(1, 100, flat)).toBe('vagrant');
  });

  it('does not guess a season from a handful of records', () => {
    expect(deriveStatus(39, 1_000_000, summerOnly)).toBe('present');
    expect(deriveStatus(40, 1_000_000, summerOnly)).toBe('breeder');
  });

  it('only reads breeding and wintering from the calendar in the north', () => {
    expect(deriveStatus(10_000, 1_000_000, summerOnly, false)).toBe('seasonal');
    expect(deriveStatus(10_000, 1_000_000, winterOnly, false)).toBe('seasonal');
    expect(deriveStatus(10_000, 1_000_000, flat, false)).toBe('resident');
  });
});

describe('matchGbifName', () => {
  const idx = buildNameIndex([
    {
      id: 'curruca_communis',
      sci: 'Curruca communis',
      rank: 'species',
      parentId: null,
      familySci: 'Sylviidae',
    },
    {
      id: 'corvus_corone',
      sci: 'Corvus corone',
      rank: 'species',
      parentId: null,
      familySci: 'Corvidae',
    },
    {
      id: 'corvus_corone_cornix',
      sci: 'Corvus corone cornix',
      rank: 'subspecies',
      parentId: 'corvus_corone',
      familySci: 'Corvidae',
    },
    { id: 'a_minor', sci: 'A minor', rank: 'species', parentId: null, familySci: 'Picidae' },
    { id: 'b_minor', sci: 'B minor', rank: 'species', parentId: null, familySci: 'Picidae' },
  ]);
  it('matches exact names, lumps and genus moves', () => {
    expect(matchGbifName('Corvus corone', 'Corvidae', idx)).toBe('corvus_corone');
    expect(matchGbifName('Corvus cornix', 'Corvidae', idx)).toBe('corvus_corone');
    expect(matchGbifName('Sylvia communis', 'Sylviidae', idx)).toBe('curruca_communis');
  });
  it('returns null when ambiguous or unknown', () => {
    expect(matchGbifName('Dendrocopos minor', 'Picidae', idx)).toBeNull();
    expect(matchGbifName('Sylvia communis', null, idx)).toBeNull();
  });
});

describe('sumByTaxon', () => {
  it('merges keys that map to one taxon and drops unmapped ones', () => {
    const keys = new Map([
      ['1', 'x'],
      ['2', 'x'],
    ]);
    const out = sumByTaxon(
      new Map([
        ['1', 3],
        ['2', 4],
        ['9', 1],
      ]),
      keys,
      (a, b) => a + b,
    );
    expect([...out]).toEqual([['x', 7]]);
  });
});
