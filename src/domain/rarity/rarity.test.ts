import type { TaxonRank } from '../lifelist/lifelist';
import { type CountryChecklist, type CountryEntry, rarestSpecies, rarityIn } from './rarity';
import { rarityLevel, rarityScore } from './score';

const entry = (rarity: number | null, more: Partial<CountryEntry> = {}): CountryEntry => ({
  status: 'resident',
  scarcity: (rarity ?? 0) / 100,
  rarity,
  atHome: true,
  homeId: null,
  homeKm: null,
  ...more,
});
const away = (homeId: string, homeKm: number) => ({ atHome: false, homeId, homeKm });
const be: CountryChecklist = new Map([
  ['robin', entry(0)],
  ['wryneck', entry(42, { status: 'migrant' })],
  ['great-grey-owl', entry(66, { status: 'vagrant', scarcity: 0.5, ...away('SE', 677) })],
  ['flamingo', entry(66, { status: 'migrant', scarcity: 0.66, ...away('FR', 0) })],
  ['homeless', entry(null)],
]);

describe('rarityScore', () => {
  it('is the scarcity in the country when the species lives there', () => {
    expect(rarityScore(0.21, null)).toBe(21);
  });

  it('climbs with the distance to the nearest home, up to 4,000 km', () => {
    expect(rarityScore(null, { km: 0, scarcity: 0 })).toBe(0);
    expect(rarityScore(null, { km: 677, scarcity: 0.42 })).toBe(66);
    expect(rarityScore(null, { km: 3885, scarcity: 0 })).toBe(99);
    expect(rarityScore(null, { km: 9000, scarcity: 0 })).toBe(100);
  });

  it('never falls below the scarcity in the country itself', () => {
    expect(rarityScore(0.9, { km: 100, scarcity: 0.1 })).toBe(90);
  });

  it('is not available when nothing is known', () => {
    expect(rarityScore(null, undefined)).toBeNull();
  });

  it('has five levels', () => {
    expect([0, 19, 20, 40, 60, 80, 100].map(rarityLevel)).toEqual([
      'common',
      'common',
      'uncommon',
      'rare',
      'veryRare',
      'exceptional',
      'exceptional',
    ]);
  });
});

describe('rarityIn', () => {
  it('says whether scarcity or distance sets the score', () => {
    expect(rarityIn('wryneck', be)).toMatchObject({ score: 42, reason: 'scarcity' });
    expect(rarityIn('great-grey-owl', be)).toMatchObject({ reason: 'distance', homeId: 'SE' });
    expect(rarityIn('flamingo', be)).toMatchObject({ score: 66, reason: 'scarcity' });
  });

  it('is not available without a checklist, an entry or a home', () => {
    expect(rarityIn('robin', null)).toBeNull();
    expect(rarityIn('stray', be)).toBeNull();
    expect(rarityIn('homeless', be)).toBeNull();
  });
});

describe('rarestSpecies', () => {
  const taxa: Record<string, TaxonRank> = {
    robin: { rank: 'species', parentId: null },
    wryneck: { rank: 'species', parentId: null },
    'wryneck-ssp': { rank: 'subspecies', parentId: 'wryneck' },
  };
  const lookup = (id: string) => taxa[id];
  const base = { certainty: 'certain' as const, isEscape: false, deletedAt: null };

  it('ranks species by their rarest sighting and rolls subspecies up', () => {
    const fr: CountryChecklist = new Map([['wryneck', entry(0)]]);
    const rows = rarestSpecies(
      [
        { ...base, id: 'a', taxonId: 'robin', observedAt: '2026-01-01T08:00', countryId: 'BE' },
        { ...base, id: 'b', taxonId: 'wryneck', observedAt: '2026-02-01T08:00', countryId: 'FR' },
        {
          ...base,
          id: 'c',
          taxonId: 'wryneck-ssp',
          observedAt: '2026-03-01T08:00',
          countryId: 'BE',
        },
        { ...base, id: 'd', taxonId: 'robin', observedAt: '2026-04-01T08:00', countryId: 'XX' },
        {
          ...base,
          id: 'e',
          taxonId: 'robin',
          observedAt: '2026-05-01T08:00',
          countryId: 'BE',
          certainty: 'possible',
        },
      ],
      lookup,
      new Map([
        ['BE', be],
        ['FR', fr],
      ]),
    );
    expect(rows.map((r) => [r.speciesId, r.sighting.id, r.rarity.score])).toEqual([
      ['wryneck', 'c', 42],
      ['robin', 'a', 0],
    ]);
  });
});
