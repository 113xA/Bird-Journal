import { countriesWithFullRegions, countryCode } from '../lib/regions-helpers.ts';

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
