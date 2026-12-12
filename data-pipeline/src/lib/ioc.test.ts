import { parseIocMultilingual, taxonId } from './ioc.ts';

const header = ['seq', 'Order', 'Family', 'IOC_15.2', 'English', 'Catalan', 'French'];

describe('parseIocMultilingual', () => {
  it('reads version and species rows', () => {
    const { version, taxa } = parseIocMultilingual([
      header,
      [
        1,
        'PICIFORMES',
        'Picidae',
        'Dryocopus martius',
        'Black Woodpecker',
        'picot negre',
        'Pic noir',
      ],
      [2, 'PASSERIFORMES', 'Paridae', 'Parus major', 'Great Tit', 'mallerenga', null],
      [null, null, null, null, null, null, null],
    ]);
    expect(version).toBe('15.2');
    expect(taxa).toEqual([
      {
        id: 'dryocopus_martius',
        sci: 'Dryocopus martius',
        nameFr: 'Pic noir',
        nameEn: 'Black Woodpecker',
        orderSci: 'Piciformes',
        familySci: 'Picidae',
        sortOrder: 1,
      },
      expect.objectContaining({ id: 'parus_major', nameFr: null }),
    ]);
  });

  it('fails loudly when a column is missing', () => {
    expect(() => parseIocMultilingual([['seq', 'Order']])).toThrow(/IOC_/);
  });
});

describe('taxonId', () => {
  it('is lowercase with underscores', () => {
    expect(taxonId('Dryocopus martius')).toBe('dryocopus_martius');
  });
});
