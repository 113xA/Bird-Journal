import { type CountryRecords, distanceKm, homeCountries, outline } from './homes.ts';

const country = (all: number, species: Record<string, number>): CountryRecords => ({
  all,
  species: new Map(Object.entries(species)),
});

describe('homeCountries', () => {
  const homes = homeCountries(
    new Map([
      ['US', country(1_000_000_000, { robin: 20_000_000, goose: 10_000_000 })],
      ['GB', country(300_000_000, { robin: 400, goose: 2_500_000 })],
      ['BE', country(50_000_000, { goose: 900_000, bittern: 3 })],
      // One trip to one marsh: an extreme share in a country with few records.
      ['TD', country(30_000, { stork: 900 })],
      ['PL', country(9_000_000, { stork: 11_000 })],
      ['FR', country(300_000_000, { stork: 35_000 })],
    ]),
  );

  it('does not take a lost bird that many people went to see for a resident', () => {
    expect(homes.get('robin')).toEqual(new Set(['US']));
  });

  it('counts countries where a species has settled', () => {
    expect(homes.get('goose')).toEqual(new Set(['US', 'GB', 'BE']));
  });

  it('is not thrown off by a country with few records', () => {
    expect(homes.get('stork')).toEqual(new Set(['TD', 'PL', 'FR']));
  });

  it('uses every record of a species that is hardly ever recorded', () => {
    expect(homes.get('bittern')).toEqual(new Set(['BE']));
  });
});

describe('distanceKm', () => {
  const square = (lon: number, lat: number) =>
    outline([
      [
        [lon, lat],
        [lon + 2, lat],
        [lon + 2, lat + 2],
        [lon, lat + 2],
        [lon, lat],
      ],
    ]);

  it('measures from edge to edge', () => {
    // 8 degrees of longitude on the equator.
    expect(distanceKm(square(0, 0), square(10, 0))).toBeCloseTo(890, -1);
  });

  it('is zero between neighbors, and works across the date line', () => {
    expect(distanceKm(square(0, 0), square(2, 0))).toBe(0);
    expect(distanceKm(square(177, 0), square(-179, 0))).toBeCloseTo(222, -1);
  });
});
