import { iucnCode, parseTaxaBindings } from './wikidata.ts';

const v = (value: string) => ({ value });
const WD = 'http://www.wikidata.org/entity/';

describe('iucnCode', () => {
  it('maps English labels to codes', () => {
    expect(iucnCode('Least Concern')).toBe('LC');
    expect(iucnCode('critically endangered')).toBe('CR');
    expect(iucnCode('something else')).toBeNull();
    expect(iucnCode(undefined)).toBeNull();
  });
});

describe('parseTaxaBindings', () => {
  it('merges rows of one item and decodes titles and file names', () => {
    const result = parseTaxaBindings([
      {
        item: v(`${WD}Q27088`),
        sci: v('Dryocopus martius'),
        statusLabel: v('Least Concern'),
        image: v('http://commons.wikimedia.org/wiki/Special:FilePath/Pic%20noir.jpg'),
        frwiki: v('https://fr.wikipedia.org/wiki/Pic_noir'),
      },
      {
        item: v(`${WD}Q27088`),
        sci: v('Dryocopus martius'),
        ebird: v('blawoo1'),
        gbif: v('2478523'),
        enwiki: v('https://en.wikipedia.org/wiki/Black_woodpecker'),
      },
    ]);
    expect(result.get('Dryocopus martius')).toEqual({
      sci: 'Dryocopus martius',
      qid: 'Q27088',
      iucn: 'LC',
      image: 'Pic noir.jpg',
      ebird: 'blawoo1',
      xenoCanto: null,
      gbif: '2478523',
      frwiki: 'Pic noir',
      enwiki: 'Black woodpecker',
    });
  });

  it('prefers the item with an eBird ID when names collide', () => {
    const result = parseTaxaBindings([
      { item: v(`${WD}Q1`), sci: v('Pica pica'), statusLabel: v('Least Concern') },
      { item: v(`${WD}Q2`), sci: v('Pica pica'), ebird: v('eurmag1') },
    ]);
    expect(result.get('Pica pica')?.qid).toBe('Q2');
  });
});
