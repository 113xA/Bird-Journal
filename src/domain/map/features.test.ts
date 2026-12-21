import type { TaxonRank } from '../lifelist/lifelist';
import { bounds, sightingPoints, type MappableSighting } from './features';

const taxa: Record<string, TaxonRank> = {
  robin: { rank: 'species', parentId: null },
  wren: { rank: 'species', parentId: null },
  'robin-ssp': { rank: 'subspecies', parentId: 'robin' },
};
const lookup = (id: string) => taxa[id];

const s = (
  id: string,
  taxonId: string,
  observedAt: string,
  lat: number | null,
  lon: number | null,
) =>
  ({
    id,
    taxonId,
    observedAt,
    lat,
    lon,
    countryId: lon != null && lon > 3 ? 'BE' : 'FR',
    certainty: 'certain',
    isEscape: false,
    deletedAt: null,
  }) satisfies MappableSighting;

const data = [
  s('a', 'robin', '2025-03-01T08:00:00+01:00', 50.8, 4.35),
  s('b', 'robin-ssp', '2026-01-05T09:00:00+01:00', 48.85, 2.35),
  s('c', 'wren', '2026-02-01T09:00:00+01:00', null, null),
  s('d', 'wren', '2026-02-02T09:00:00+01:00', 95, 0),
];

describe('sightingPoints', () => {
  it('keeps countable sightings with a valid position, as [lon, lat]', () => {
    const c = sightingPoints(
      data,
      lookup,
      { year: null, speciesId: null, countryId: null },
      new Set(['a']),
    );
    expect(c.features.map((f) => [f.id, f.geometry.coordinates, f.properties])).toEqual([
      ['a', [4.35, 50.8], { id: 'a', speciesId: 'robin', lifer: true }],
      ['b', [2.35, 48.85], { id: 'b', speciesId: 'robin', lifer: false }],
    ]);
  });

  it('filters by year and by species (subspecies roll up)', () => {
    expect(
      sightingPoints(data, lookup, { year: 2026, speciesId: null, countryId: null }).features,
    ).toHaveLength(1);
    expect(
      sightingPoints(data, lookup, { year: null, speciesId: 'robin', countryId: null }).features,
    ).toHaveLength(2);
    expect(
      sightingPoints(data, lookup, { year: null, speciesId: 'wren', countryId: null }).features,
    ).toHaveLength(0);
  });

  it('filters by country', () => {
    const c = sightingPoints(data, lookup, { year: null, speciesId: null, countryId: 'BE' });
    expect(c.features.map((f) => f.id)).toEqual(['a']);
  });

  it('bounds wraps every point, or is null when empty', () => {
    const c = sightingPoints(data, lookup, { year: null, speciesId: null, countryId: null });
    expect(bounds(c)).toEqual([2.35, 48.85, 4.35, 50.8]);
    expect(bounds({ type: 'FeatureCollection', features: [] })).toBeNull();
  });

  it('bounds widens a single point to the minimum span', () => {
    const one = sightingPoints([data[0]!], lookup, {
      year: null,
      speciesId: null,
      countryId: null,
    });
    expect(bounds(one, 0.1)).toEqual([4.3, 50.75, 4.4, 50.85].map((v) => expect.closeTo(v, 6)));
  });
});
