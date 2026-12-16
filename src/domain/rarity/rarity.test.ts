import type { TaxonRank } from '../lifelist/lifelist';
import { type CountryChecklist, rarestSpecies, rarityIn } from './rarity';

const be: CountryChecklist = new Map([
  ['robin', { status: 'resident', scarcity: 0 }],
  ['wryneck', { status: 'migrant', scarcity: 0.6 }],
  ['odd', { status: null, scarcity: 0.5 }],
]);

describe('rarityIn', () => {
  it('weights scarcity 50%, status 30%, IUCN 20%', () => {
    expect(rarityIn('robin', 'LC', be)).toMatchObject({ score: 0, status: 'resident' });
    // 0.5*60 + 0.3*40 + 0.2*0 = 42
    expect(rarityIn('wryneck', 'LC', be)).toMatchObject({ score: 42, factor: 'scarcity' });
    // 0.5*60 + 0.3*40 + 0.2*50 = 52
    expect(rarityIn('wryneck', 'VU', be)?.score).toBe(52);
  });

  it('treats a species with no record in the country as the scarcest vagrant', () => {
    expect(rarityIn('stray', 'LC', be)).toMatchObject({
      score: 80,
      status: 'vagrant',
      scarcity: 1,
      factor: 'scarcity',
    });
  });

  it('shares out the IUCN weight when the category is missing or data deficient', () => {
    // (0.5*60 + 0.3*40) / 0.8 = 52.5 -> 53
    expect(rarityIn('wryneck', null, be)?.score).toBe(53);
    expect(rarityIn('wryneck', 'DD', be)?.score).toBe(53);
  });

  it('uses a middle status when the species is recorded without one', () => {
    expect(rarityIn('odd', 'LC', be)?.status).toBe('breeder');
  });

  it('is not available without a checklist', () => {
    expect(rarityIn('robin', 'LC', null)).toBeNull();
    expect(rarityIn('robin', 'LC', new Map())).toBeNull();
  });

  it('names IUCN as the factor when it adds the most', () => {
    const r = rarityIn('robin', 'CR', be);
    expect(r).toMatchObject({ score: 20, factor: 'iucn' });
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
    const fr: CountryChecklist = new Map([['wryneck', { status: 'resident', scarcity: 0 }]]);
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
      () => 'LC',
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
