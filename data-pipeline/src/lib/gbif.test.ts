import { deriveStatus, relativePresence, scarcityByRank } from './gbif.ts';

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
    expect(deriveStatus(24, 1_000, flat)).toBe('vagrant');
    expect(deriveStatus(100, 54_000_000, flat)).toBe('vagrant');
    expect(deriveStatus(200, 54_000_000, flat)).toBe('resident');
  });
});
