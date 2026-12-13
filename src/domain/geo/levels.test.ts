import { levelsFrom, type RegionNode } from './levels';

const nodes: RegionNode[] = [
  { id: 'C-EU', level: 'continent', parentId: null },
  { id: 'FR', level: 'country', parentId: 'C-EU' },
  { id: 'R-FR-IDF', level: 'admin1', parentId: 'FR' },
  { id: 'FR-78', level: 'admin2', parentId: 'R-FR-IDF' },
  { id: 'BE', level: 'country', parentId: 'C-EU' },
  { id: 'BE-BRU', level: 'admin1', parentId: 'BE' },
];
const byId = new Map(nodes.map((n) => [n.id, n]));

describe('levelsFrom', () => {
  it('fills every level from a department up', () => {
    expect(levelsFrom('FR-78', byId)).toEqual({
      continentId: 'C-EU',
      countryId: 'FR',
      admin1Id: 'R-FR-IDF',
      admin2Id: 'FR-78',
    });
  });
  it('leaves missing levels null', () => {
    expect(levelsFrom('BE-BRU', byId)).toEqual({
      continentId: 'C-EU',
      countryId: 'BE',
      admin1Id: 'BE-BRU',
      admin2Id: null,
    });
  });
});
