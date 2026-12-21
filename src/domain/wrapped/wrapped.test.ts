import type { BadgeStatus } from '../badges/badges';
import type { PlacedSighting } from '../catalog/progress';
import type { TaxonRank } from '../lifelist/lifelist';
import { buildWrapped, wrappedYears } from './wrapped';

const lookup = () => ({ rank: 'species', parentId: null });
const base = {
  certainty: 'certain' as const,
  isEscape: false,
  deletedAt: null,
  continentId: 'C-EU',
  admin1Id: null,
  admin2Id: null,
};
let n = 0;
const s = (
  taxonId: string,
  observedAt: string,
  countryId: string | null = 'BE',
): PlacedSighting => ({
  ...base,
  id: `o${++n}`,
  taxonId,
  observedAt,
  countryId,
});

const sightings = [
  s('robin', '2025-06-01T08:00'),
  s('robin', '2026-01-03T08:00'),
  s('wren', '2026-01-03T09:00'),
  s('wryneck', '2026-05-10T07:00', 'FR'),
  s('robin', '2026-05-10T07:30', 'FR'),
  s('wren', '2026-05-11T07:00'),
  { ...s('ghost', '2026-05-12T07:00'), certainty: 'possible' as const },
];
const rarity = (score: number) => ({
  score,
  reason: 'scarcity' as const,
  status: 'vagrant' as const,
  homeId: null,
  homeKm: null,
});
const rarityOf = (id: string) => {
  const x = sightings.find((y) => y.id === id);
  if (!x?.taxonId) return null;
  return { speciesId: x.taxonId, rarity: rarity(x.taxonId === 'wryneck' ? 70 : 5) };
};
const familyOf = (id: string) => (id === 'wryneck' ? 'Picidae' : 'Small birds');
const badge = (id: string, at: string | null): BadgeStatus => ({
  id,
  group: 'life',
  target: 10,
  current: 10,
  earned: at ? { at, observationId: 'x' } : null,
});

describe('wrapped', () => {
  it('lists years with countable sightings, latest first', () => {
    expect(wrappedYears(sightings, lookup)).toEqual([2026, 2025]);
  });

  it('sums the year from the journal only', () => {
    const w = buildWrapped(
      2026,
      sightings,
      lookup,
      rarityOf,
      [
        badge('life-10', '2026-05-10T07:00'),
        badge('life-50', '2025-01-01T08:00'),
        badge('life-100', null),
      ],
      familyOf,
    );
    expect(w).toMatchObject({
      year: 2026,
      species: 3,
      sightings: 5,
      days: 3,
      lifers: [
        { speciesId: 'wren', at: '2026-01-03T09:00' },
        { speciesId: 'wryneck', at: '2026-05-10T07:00' },
      ],
      firstBird: { speciesId: 'robin', at: '2026-01-03T08:00' },
      topFamily: { familySci: 'Small birds', species: 2, speciesId: 'robin' },
      bestMonth: 4,
      bestDay: { date: '2026-01-03', species: 2 },
      mostSeen: { speciesId: 'robin', count: 2 },
      countries: 2,
      topCountry: { countryId: 'BE', species: 2 },
      badges: [{ id: 'life-10', target: 10, at: '2026-05-10T07:00' }],
    });
    expect(w?.rarest).toMatchObject({ speciesId: 'wryneck', countryId: 'FR' });
    expect(w?.months).toEqual([2, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('is null for a year without countable sightings', () => {
    expect(buildWrapped(2024, sightings, lookup, rarityOf, [], familyOf)).toBeNull();
  });

  it('leaves out "most seen" when nothing was seen twice', () => {
    expect(buildWrapped(2025, sightings, lookup, rarityOf, [], familyOf)?.mostSeen).toBeNull();
  });
});

describe('undated sightings', () => {
  const taxa: Record<string, TaxonRank> = {
    robin: { rank: 'species', parentId: null },
    wren: { rank: 'species', parentId: null },
  };
  const lookupTaxa = (id: string) => taxa[id];
  const p = (id: string, taxonId: string, observedAt: string) =>
    ({
      id,
      taxonId,
      observedAt,
      certainty: 'certain',
      isEscape: false,
      deletedAt: null,
      countryId: 'FR',
      continentId: null,
      admin1Id: null,
      admin2Id: null,
    }) satisfies PlacedSighting;
  const noRarity = () => null;
  const noFamily = () => null;

  test('years never contain 0 or NaN', () => {
    expect(
      wrappedYears([p('a', 'robin', ''), p('b', 'robin', '2025-03-01T08:00+01:00')], lookupTaxa),
    ).toEqual([2025]);
    expect(wrappedYears([p('a', 'wren', '')], lookupTaxa)).toEqual([]);
  });

  test('a species seen undated is not a lifer of a later year', () => {
    const sightings = [p('a', 'wren', ''), p('b', 'wren', '2025-03-01T08:00+01:00')];
    const w = buildWrapped(2025, sightings, lookupTaxa, noRarity, [], noFamily);
    expect(w?.lifers).toEqual([]);
    expect(w?.species).toBe(1);
    expect(w?.sightings).toBe(1);
  });

  test('a year with only undated sightings has no wrapped', () => {
    expect(
      buildWrapped(2025, [p('a', 'robin', '')], lookupTaxa, noRarity, [], noFamily),
    ).toBeNull();
  });
});
