import { iucnFromAviList, isExtinct, matchIocNames, parseAviList } from './avilist.ts';
import type { Cell } from './ioc.ts';

const HEADER = [
  '#',
  'RANK',
  'ORDER',
  'FAMILY',
  'SCIENTIFIC NAME',
  'ENGLISH NAME: AVILIST',
  'ENGLISH NAME: CLEMENTS v2026',
  'ENGLISH NAME: BIRDLIFE v10',
  'RANGE',
  'EXTINCTION STATUS',
  'IUCN RED LIST CATEGORY',
  'SPECIES CODE CORNELL LAB',
  'AVIBASE ID',
];
const row = (...cells: Cell[]): Cell[] => cells;

describe('parseAviList', () => {
  const rows: Cell[][] = [
    HEADER,
    row(
      1,
      'family',
      'Piciformes',
      'Picidae',
      'Picidae',
      'Woodpeckers',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ),
    row(
      2,
      'species',
      'Piciformes',
      'Picidae',
      'Dryocopus martius',
      'Black Woodpecker',
      'Black Woodpecker',
      'Black Woodpecker',
      'Eurasia',
      null,
      'LC',
      'blawoo1',
      'avibase-X',
    ),
    row(
      3,
      'subspecies',
      'Piciformes',
      'Picidae',
      'Dryocopus martius khamensis',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ),
    row(
      4,
      'species',
      'Piciformes',
      'Picidae',
      'Campephilus principalis',
      'Ivory-billed Woodpecker',
      'Ivory-billed Woodpecker',
      'Ivory-billed Woodpecker',
      null,
      '(possibly extinct)',
      'CR (PE)',
      null,
      null,
    ),
    row(
      5,
      'species',
      'Columbiformes',
      'Raphidae',
      'Raphus cucullatus',
      'Dodo',
      'Dodo',
      'Dodo',
      null,
      'Extinct',
      'EX',
      null,
      null,
    ),
    row(
      6,
      'subspecies',
      'Columbiformes',
      'Raphidae',
      'Raphus cucullatus foo',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ),
  ];
  const taxa = parseAviList(rows);

  it('keeps species and subspecies, drops extinct ones and their subspecies', () => {
    expect(taxa.map((t) => t.id)).toEqual([
      'dryocopus_martius',
      'dryocopus_martius_khamensis',
      'campephilus_principalis',
    ]);
  });

  it('fills family English name, codes and parent', () => {
    expect(taxa[0]).toMatchObject({
      familyEn: 'Woodpeckers',
      iucn: 'LC',
      ebirdCode: 'blawoo1',
      range: 'Eurasia',
      altNamesEn: [],
    });
    expect(taxa[1]).toMatchObject({ rank: 'subspecies', parentId: 'dryocopus_martius' });
    expect(taxa[2]?.iucn).toBe('CR');
  });
});

describe('iucnFromAviList / isExtinct', () => {
  it('normalizes codes', () => {
    expect(iucnFromAviList('CR (PEW)')).toBe('CR');
    expect(iucnFromAviList(null)).toBeNull();
    expect(iucnFromAviList('NR')).toBeNull();
  });
  it('detects extinct only', () => {
    expect(isExtinct('Extinct')).toBe(true);
    expect(isExtinct('(extinct)')).toBe(true);
    expect(isExtinct('Possibly Extinct')).toBe(false);
    expect(isExtinct('Extinct in the Wild')).toBe(false);
  });
});

describe('matchIocNames', () => {
  const ioc = [
    { sci: 'Dryocopus martius', nameFr: 'Pic noir', familySci: 'Picidae' },
    { sci: 'Oldgenus minor', nameFr: 'Petit truc', familySci: 'Picidae' },
    { sci: 'Oldgenus major', nameFr: 'Grand truc', familySci: 'Picidae' },
  ];

  it('matches exact names, then unique genus moves', () => {
    const m = matchIocNames(
      [
        { id: 'dryocopus_martius', sci: 'Dryocopus martius', familySci: 'Picidae' },
        { id: 'newgenus_minor', sci: 'Newgenus minor', familySci: 'Picidae' },
      ],
      ioc,
    );
    expect(m.get('dryocopus_martius')?.nameFr).toBe('Pic noir');
    expect(m.get('newgenus_minor')).toEqual({ iocSci: 'Oldgenus minor', nameFr: 'Petit truc' });
  });

  it('gives no name when two species claim the same IOC entry', () => {
    const m = matchIocNames(
      [
        { id: 'a_major', sci: 'A major', familySci: 'Picidae' },
        { id: 'b_major', sci: 'B major', familySci: 'Picidae' },
      ],
      ioc,
    );
    expect(m.size).toBe(0);
  });
});
