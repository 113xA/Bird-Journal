import {
  type CountryProps,
  countriesWithFullRegions,
  countryCode,
  mergeCountries,
} from '../lib/regions-helpers.ts';

describe('countryCode', () => {
  it('prefers the corrected ISO column (France is -99 in ISO_A2)', () => {
    expect(countryCode({ ISO_A2_EH: 'FR', ISO_A2: '-99' })).toBe('FR');
  });
  it('returns null when no valid code exists', () => {
    expect(countryCode({ ISO_A2_EH: '-99', ISO_A2: '-99' })).toBeNull();
  });
});

describe('countriesWithFullRegions', () => {
  it('keeps only countries where every unit names its region', () => {
    const units = [
      { iso_a2: 'FR', region: 'Grand Est', region_cod: 'FR-GES' },
      { iso_a2: 'FR', region: 'Hauts-de-France', region_cod: 'FR-HDF' },
      { iso_a2: 'GB', region: 'North West', region_cod: 'GB.MS' },
      { iso_a2: 'GB', region: null, region_cod: null },
      { iso_a2: 'DE', region: null, region_cod: null },
    ];
    expect([...countriesWithFullRegions(units)]).toEqual(['FR']);
  });
});

describe('mergeCountries', () => {
  const box = (name: string, code: string, x: number, size: number) => ({
    type: 'Feature' as const,
    properties: { NAME: name, ISO_A2: code, ISO_A2_EH: code, CONTINENT: 'Oceania' } as CountryProps,
    geometry: {
      type: 'Polygon' as const,
      coordinates: [
        [
          [x, 0],
          [x + size, 0],
          [x + size, size],
          [x, 0],
        ],
      ],
    },
  });

  it('keeps the name of the largest part and the outline of all', () => {
    const merged = mergeCountries([
      box('Australia', 'AU', 100, 30),
      box('Fiji', 'FJ', 170, 2),
      box('Ashmore and Cartier Islands', 'AU', 90, 1),
    ]);
    expect(merged.map(([code, f]) => [code, f.properties.NAME])).toEqual([
      ['AU', 'Australia'],
      ['FJ', 'Fiji'],
    ]);
    expect(merged[0]?.[1].geometry.coordinates).toHaveLength(2);
  });
});
