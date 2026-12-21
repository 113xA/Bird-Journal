import { type InatPhoto, type InatTaxon, matchInatTaxon, pickPhoto } from './inat.ts';

const photo = (id: number, license_code: string | null): InatPhoto => ({
  id,
  license_code,
  attribution: '(c) Someone, some rights reserved (CC BY)',
  url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${id}/square.jpg`,
});

describe('pickPhoto', () => {
  it('prefers a free licence, then a non-commercial one', () => {
    const free = pickPhoto([photo(1, null), photo(2, 'cc-by-nc'), photo(3, 'cc-by')]);
    expect(free).toMatchObject({
      heroUrl: 'https://inaturalist-open-data.s3.amazonaws.com/photos/3/large.jpg',
      author: 'Someone',
      license: 'CC BY 4.0',
      nc: false,
    });
    expect(pickPhoto([photo(1, null), photo(2, 'cc-by-nc')])).toMatchObject({ nc: true });
  });
  it('refuses photos with no licence or no right to crop', () => {
    expect(pickPhoto([photo(1, null), photo(2, 'cc-by-nd'), photo(3, 'cc-by-nc-nd')])).toBeNull();
  });
});

describe('matchInatTaxon', () => {
  const taxon = (t: Partial<InatTaxon>): InatTaxon => ({
    id: 1,
    name: 'Pica pica',
    rank: 'species',
    iconic_taxon_name: 'Aves',
    ...t,
  });
  it('takes the same name, or a synonym spelled the same, and only birds', () => {
    expect(matchInatTaxon('Pica pica', [taxon({})])?.id).toBe(1);
    expect(matchInatTaxon('Pica old', [taxon({ matched_term: 'Pica old' })])?.id).toBe(1);
    expect(matchInatTaxon('Pica old', [taxon({ matched_term: 'Pica' })])).toBeNull();
    expect(matchInatTaxon('Pica pica', [taxon({ iconic_taxon_name: 'Plantae' })])).toBeNull();
  });
});
