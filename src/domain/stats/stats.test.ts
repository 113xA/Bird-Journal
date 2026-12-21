import { lifeList, type TaxonRank } from '../lifelist/lifelist';
import { byMonth, byYear, liferCurve, topCountries, totals, type PlacedSighting } from './stats';

const taxa: Record<string, TaxonRank> = {
  robin: { rank: 'species', parentId: null },
  wren: { rank: 'species', parentId: null },
  tit: { rank: 'species', parentId: null },
  'robin-ssp': { rank: 'subspecies', parentId: 'robin' },
};
const lookup = (id: string) => taxa[id];

let n = 0;
const s = (taxonId: string, observedAt: string, extra: Partial<PlacedSighting> = {}) =>
  ({
    id: `o${++n}`,
    taxonId,
    observedAt,
    certainty: 'certain',
    isEscape: false,
    deletedAt: null,
    countryId: 'FR',
    ...extra,
  }) satisfies PlacedSighting;

const data: PlacedSighting[] = [
  s('robin', '2025-03-01T08:00:00+01:00'),
  s('wren', '2025-03-20T08:00:00+01:00', { countryId: 'BE' }),
  s('robin-ssp', '2026-01-05T09:00:00+01:00'),
  s('tit', '2026-01-05T10:00:00+01:00'),
  s('tit', '2026-02-10T10:00:00+01:00', { certainty: 'possible' }),
  s('wren', '2026-04-02T10:00:00+02:00', { deletedAt: '2026-04-03T00:00:00Z' }),
];
const list = lifeList(data, lookup);

describe('stats', () => {
  it('totals count only countable sightings', () => {
    expect(totals(data, lookup)).toEqual({ species: 3, sightings: 4, countries: 2, days: 3 });
  });

  it('byYear gives species, lifers and sightings per year, newest first', () => {
    expect(byYear(data, list, lookup)).toEqual([
      { year: 2026, species: 2, lifers: 1, sightings: 2 },
      { year: 2025, species: 2, lifers: 2, sightings: 2 },
    ]);
  });

  it('byMonth counts distinct species per month', () => {
    expect(byMonth(data, 2026, lookup)).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('liferCurve keeps the last total of each month', () => {
    expect(liferCurve(list)).toEqual([
      { month: '2025-03', total: 2 },
      { month: '2026-01', total: 3 },
    ]);
  });

  it('topCountries ranks by species', () => {
    expect(topCountries(data, lookup)).toEqual([
      { countryId: 'FR', species: 2 },
      { countryId: 'BE', species: 1 },
    ]);
  });

  it('handles an empty journal', () => {
    expect(totals([], lookup)).toEqual({ species: 0, sightings: 0, countries: 0, days: 0 });
    expect(byYear([], [], lookup)).toEqual([]);
    expect(liferCurve([])).toEqual([]);
  });
});

describe('undated sightings', () => {
  test('totals count an undated species but not its day', () => {
    const sightings = [s('robin', '2025-03-01T08:00:00+01:00'), s('wren', '')];
    expect(totals(sightings, lookup)).toEqual({ species: 2, sightings: 2, countries: 1, days: 1 });
  });

  test('byYear drops undated sightings and their lifers', () => {
    const sightings = [s('robin', '2025-03-01T08:00:00+01:00'), s('wren', '')];
    expect(byYear(sightings, lifeList(sightings, lookup), lookup)).toEqual([
      { year: 2025, species: 1, lifers: 1, sightings: 1 },
    ]);
  });

  test('a species seen only undated has no year row', () => {
    const sightings = [s('wren', '')];
    expect(byYear(sightings, lifeList(sightings, lookup), lookup)).toEqual([]);
  });

  test('liferCurve has no point for undated species but counts them in the total', () => {
    const sightings = [
      s('wren', ''),
      s('robin', '2025-03-01T08:00:00+01:00'),
      s('tit', '2025-03-20T08:00:00+01:00'),
    ];
    expect(liferCurve(lifeList(sightings, lookup))).toEqual([{ month: '2025-03', total: 3 }]);
  });

  test('byMonth ignores undated sightings', () => {
    const sightings = [s('wren', ''), s('robin', '2025-03-01T08:00:00+01:00')];
    expect(byMonth(sightings, 2025, lookup)[2]).toBe(1);
    expect(byMonth(sightings, 2025, lookup).reduce((a, b) => a + b, 0)).toBe(1);
  });
});
