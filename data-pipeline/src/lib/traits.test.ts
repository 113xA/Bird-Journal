import { parseAmniote, parseAvonet, parseCsv } from './traits.ts';

describe('parseCsv', () => {
  it('handles quotes, escaped quotes and CRLF', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3\r\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
  });
});

describe('parseAmniote', () => {
  const header =
    'class,genus,species,litter_or_clutch_size_n,litters_or_clutches_per_y,incubation_d,fledging_age_d,adult_body_mass_g,maximum_longevity_y';
  it('reads bird rows and drops -999 values', () => {
    const rows = parseCsv(
      `${header}\nAves,Dryocopus,martius,4.8,1,12,27,321,-999\nMammalia,Mus,musculus,6,5,-999,-999,20,4`,
    );
    const traits = parseAmniote(rows);
    expect([...traits.keys()]).toEqual(['Dryocopus martius']);
    expect(traits.get('Dryocopus martius')).toEqual([
      { key: 'clutch', value: 4.8, unit: 'eggs' },
      { key: 'broods_per_year', value: 1, unit: 'broods' },
      { key: 'incubation_d', value: 12, unit: 'days' },
      { key: 'fledging_d', value: 27, unit: 'days' },
      { key: 'mass_g', value: 321, unit: 'g' },
    ]);
  });
});

describe('parseAvonet', () => {
  it('reads mass and categorical traits, skipping NA', () => {
    const rows = [
      [
        'Sequence',
        'Species1',
        'Mass',
        'Habitat',
        'Migration',
        'Trophic.Niche',
        'Primary.Lifestyle',
      ],
      [1, 'Dryocopus martius', 321, 'Forest', 1, 'Invertivore', 'Insessorial'],
      [2, 'Parus major', 'NA', 'NA', 2, 'NA', 'NA'],
    ];
    const traits = parseAvonet(rows);
    expect(traits.get('Dryocopus martius')).toEqual([
      { key: 'mass_g', value: 321, unit: 'g' },
      { key: 'habitat', text: 'Forest' },
      { key: 'diet', text: 'Invertivore' },
      { key: 'lifestyle', text: 'Insessorial' },
      { key: 'migration', text: 'sedentary' },
    ]);
    expect(traits.get('Parus major')).toEqual([{ key: 'migration', text: 'partial' }]);
  });
});
