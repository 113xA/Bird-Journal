import {
  isDated,
  isLifer,
  lifeList,
  type Sighting,
  speciesOf,
  type TaxonLookup,
  UNDATED,
} from './lifelist';

const taxa: Record<string, { rank: string; parentId: string | null }> = {
  pica_pica: { rank: 'species', parentId: null },
  corvus_corone: { rank: 'species', parentId: null },
  corvus_corone_cornix: { rank: 'subspecies', parentId: 'corvus_corone' },
};
const lookup: TaxonLookup = (id) => taxa[id];

const s = (
  id: string,
  taxonId: string | null,
  day: string,
  extra: Partial<Sighting> = {},
): Sighting => ({
  id,
  taxonId,
  observedAt: `2026-${day}T08:00:00+01:00`,
  certainty: 'certain',
  isEscape: false,
  deletedAt: null,
  ...extra,
});

describe('speciesOf', () => {
  it('rolls subspecies up to the species', () => {
    expect(speciesOf('corvus_corone_cornix', lookup)).toBe('corvus_corone');
    expect(speciesOf('pica_pica', lookup)).toBe('pica_pica');
    expect(speciesOf('unknown', lookup)).toBeNull();
  });
});

describe('lifeList', () => {
  it('orders species by first countable sighting and counts sightings', () => {
    const list = lifeList(
      [
        s('3', 'pica_pica', '03-01'),
        s('1', 'corvus_corone_cornix', '01-10'),
        s('2', 'pica_pica', '02-01', { certainty: 'possible' }),
        s('4', 'corvus_corone', '04-01'),
        s('5', 'pica_pica', '01-01', { isEscape: true }),
        s('6', 'pica_pica', '01-02', { deletedAt: '2026-01-03' }),
        s('7', null, '01-01'),
      ],
      lookup,
    );
    expect(list.map((e) => [e.ring, e.speciesId, e.first.id, e.count])).toEqual([
      [1, 'corvus_corone', '1', 2],
      [2, 'pica_pica', '3', 1],
    ]);
  });
});

describe('isLifer', () => {
  it('is true only for the first countable sighting of a species', () => {
    const earlier = s('1', 'corvus_corone_cornix', '01-10');
    expect(isLifer(s('9', 'corvus_corone', '02-01'), [earlier], lookup)).toBe(false);
    expect(isLifer(s('9', 'pica_pica', '02-01'), [earlier], lookup)).toBe(true);
    expect(isLifer(s('9', 'pica_pica', '02-01', { certainty: 'possible' }), [], lookup)).toBe(
      false,
    );
  });

  it('is false for a backdated sighting of a species already on the list', () => {
    const later = s('1', 'corvus_corone', '06-01');
    expect(isLifer(s('9', 'corvus_corone_cornix', '01-01'), [later], lookup)).toBe(false);
  });

  it('ignores non-countable and same-id sightings', () => {
    const candidate = s('9', 'pica_pica', '02-01');
    const others = [
      candidate,
      s('2', 'pica_pica', '01-01', { certainty: 'possible' }),
      s('3', 'pica_pica', '01-02', { isEscape: true }),
      s('4', 'pica_pica', '01-03', { deletedAt: '2026-01-04' }),
    ];
    expect(isLifer(candidate, others, lookup)).toBe(true);
  });
});

describe('undated sightings', () => {
  const undated = (id: string, taxonId: string) => s(id, taxonId, '01-01', { observedAt: UNDATED });

  test('isDated is false only for the undated marker', () => {
    expect(UNDATED).toBe('');
    expect(isDated({ observedAt: '' })).toBe(false);
    expect(isDated({ observedAt: '2026-05-01T08:00+02:00' })).toBe(true);
  });

  test('an undated sighting sorts before every dated one in the life list', () => {
    const list = lifeList([s('a', 'pica_pica', '03-01'), undated('b', 'corvus_corone')], lookup);
    expect(list.map((e) => [e.speciesId, e.first.id])).toEqual([
      ['corvus_corone', 'b'],
      ['pica_pica', 'a'],
    ]);
    expect(list[0]?.first.observedAt).toBe('');
  });
});
