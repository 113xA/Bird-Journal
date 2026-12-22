import { csvLine, decodeText, detectDelimiter, parseDelimited } from './csv';
import { ebirdCsv, type ExportRow, journalCsv } from './export';
import { columnsOf, isUsable, readTable } from './formats';
import { matchNames, type NameHit, termsOf } from './match';
import { cleanSci, dateOrder, parseDate, parseTable, parseTime } from './parse';
import { planImport } from './plan';

const read = (text: string) => parseTable(readTable(parseDelimited(text))!);

// Column names as documented; the sightings are made up.
const EBIRD = `Submission ID,Common Name,Scientific Name,Taxonomic Order,Count,State/Province,County,Location ID,Location,Latitude,Longitude,Date,Time,Protocol,Duration (Min),All Obs Reported,Distance Traveled (km),Area Covered (ha),Number of Observers,Breeding Code,Observation Details,Checklist Comments,ML Catalog Numbers
S1,Eurasian Blackbird,Turdus merula,100,2,BE-WLG,,L1,"Parc, Liège",50.63,5.57,2026-05-01,08:12 PM,eBird - Traveling Count,30,1,1.0,,1,S,"Singing, loud",,
S1,Herring Gull,Larus argentatus [argentatus Group],101,X,BE-WLG,,L1,"Parc, Liège",50.63,5.57,2026-05-01,08:12 PM,eBird - Traveling Count,30,1,1.0,,1,,,,
S1,gull sp.,Larus sp.,102,3,BE-WLG,,L1,"Parc, Liège",50.63,5.57,2026-05-01,08:12 PM,eBird - Traveling Count,30,1,1.0,,1,,,,
S1,Mallard (Domestic type),Anas platyrhynchos (Domestic type),103,1,BE-WLG,,L1,"Parc, Liège",50.63,5.57,2026-05-01,08:12 PM,eBird - Traveling Count,30,1,1.0,,1,,,,
`;

const FAUNE = [
  'ID_SIGHTING\tNAME_SPECIES\tLATIN_SPECIES\tDATE\tTIMING\tPLACE\tCOORD_LAT\tCOORD_LON\tESTIMATION_CODE\tTOTAL_COUNT\tATLAS_CODE\tCOMMENT',
  'Ref\tNom espèce\tNom latin\tDate\tHoraire\tLieu-dit\tLat (WGS84)\tLong (WGS84)\tEstimation\tNombre\tCode atlas\tRemarque',
  '11\tMerle noir\tTurdus merula\t01.05.2026\t08:12\tLe Bois\t48,85\t2,35\t=\t2\t3\tchante',
  '12\tMésange bleue\tCyanistes caeruleus\t02.05.2026\t\tLe Bois\t48,85\t2,35\tNon compté\t0\t\t',
  '13\tPie bavarde\tPica pica\t02.05.2026\t\tLe Bois\t48,85\t2,35\t=\t0\t\t',
  '14\tPie bavarde\tPica pica\t31.02.2026\t\tLe Bois\t48,85\t2,35\t=\t1\t\t',
  '15\tPie bavarde\tPica pica\t03.05.2026\t\tLe Bois\t48,85\t2,35\t>\t20\t\t',
].join('\r\n');

describe('csv', () => {
  it('reads quotes, line breaks in quotes and CRLF', () => {
    expect(parseDelimited('a;b\r\n"x;1";"say ""hi""\nthere"\r\n\r\n')).toEqual([
      ['a', 'b'],
      ['x;1', 'say "hi"\nthere'],
    ]);
  });
  it('finds the separator outside quotes', () => {
    expect(detectDelimiter('"a,b,c";d\n1,2,3,4')).toBe(';');
    expect(detectDelimiter('a\tb\tc,d')).toBe('\t');
  });
  it('reads UTF-8 with a mark, UTF-16 and Windows-1252', () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0xc3, 0xa9]))).toBe('é');
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0xe9, 0x00]))).toBe('é');
    expect(decodeText(new Uint8Array([0x9c, 0xe9]))).toBe('œé');
  });
  it('quotes cells and defuses formulas', () => {
    expect(csvLine(['a,b', '=1+1', -2, null])).toBe(`"a,b",'=1+1,-2,`);
  });
});

describe('dates and times', () => {
  it('is day-first unless the file shows months first', () => {
    expect(dateOrder(['01/02/2026', '25/02/2026'])).toBe('dmy');
    expect(dateOrder(['01/02/2026', '02/25/2026'])).toBe('mdy');
    expect(parseDate('01.05.2026', 'dmy')).toBe('2026-05-01');
    expect(parseDate('05/01/2026', 'mdy')).toBe('2026-05-01');
    expect(parseDate('31.02.2026', 'dmy')).toBeNull();
  });
  it('reads 12-hour, 24-hour and split times', () => {
    expect(parseTime('12:05 AM')).toBe('00:05:00');
    expect(parseTime('08:12 PM')).toBe('20:12:00');
    expect(parseTime('8h05')).toBe('08:05:00');
    expect(parseTime('8', '5')).toBe('08:05:00');
    expect(parseTime('8')).toBeNull();
    expect(parseTime('')).toBeNull();
  });
});

describe('cleanSci', () => {
  it('keeps the species or subspecies and drops qualifiers', () => {
    expect(cleanSci('Larus argentatus [argentatus Group]')?.sci).toBe('Larus argentatus');
    expect(cleanSci('Motacilla alba alba/dukhunensis')?.sci).toBe('Motacilla alba');
    expect(cleanSci('Motacilla alba yarrellii')?.sci).toBe('Motacilla alba yarrellii');
    expect(cleanSci('Passer domesticus Linnaeus')?.sci).toBe('Passer domesticus');
    expect(cleanSci('Anas platyrhynchos (Domestic type)')).toEqual({
      sci: 'Anas platyrhynchos',
      escape: true,
    });
  });
  it('refuses names that are not one species', () => {
    for (const n of ['Larus sp.', 'Aythya marila/affinis', 'Anas crecca x carolinensis', 'Aves']) {
      expect(cleanSci(n)).toBeNull();
    }
  });
});

describe('eBird file', () => {
  const file = read(EBIRD);
  it('is recognised and read', () => {
    expect(file.origin).toBe('ebird');
    expect(file.rows[0]).toMatchObject({
      line: 2,
      sci: 'Turdus merula',
      observedAt: '2026-05-01T20:12:00',
      lat: 50.63,
      lon: 5.57,
      count: 2,
      breedingCode: 'S',
      notes: 'Singing, loud',
      place: 'Parc, Liège',
      externalId: 'S1:Turdus merula',
    });
    expect(file.rows[1]).toMatchObject({ count: null, countPresent: true });
    expect(file.rows[2]).toMatchObject({ sci: 'Anas platyrhynchos', isEscape: true });
  });
  it('reports what it leaves out', () => {
    expect(file.skipped).toEqual([{ line: 4, reason: 'notSpecies', text: 'gull sp.' }]);
  });
});

describe('Faune-France file', () => {
  const file = read(FAUNE);
  it('skips the second header line and reads day-first dates and decimal commas', () => {
    expect(file.origin).toBe('faune_france');
    expect(file.rows.map((r) => r.externalId)).toEqual(['11', '12', '15']);
    expect(file.rows[0]).toMatchObject({
      line: 3,
      observedAt: '2026-05-01T08:12:00',
      lat: 48.85,
      lon: 2.35,
      breedingCode: '3',
    });
  });
  it('tells "not counted" from "none seen", and keeps a minimum count visible', () => {
    expect(file.rows[1]).toMatchObject({ observedAt: '2026-05-02', countPresent: true });
    expect(file.rows[2]).toMatchObject({ count: 20, notes: '> 20' });
    expect(file.skipped.map((s) => [s.line, s.reason])).toEqual([
      [5, 'absence'],
      [6, 'date'],
    ]);
  });
  it('leaves out second-hand records and flags several observers', () => {
    const f = read(
      'Nom latin;Date;Donnée de seconde main;Nom\nPica pica;01.05.2026;Oui;A\nPica pica;01.05.2026;Non;A\nPica pica;02.05.2026;Non;B\n',
    );
    expect(f.skipped).toHaveLength(1);
    expect(f.severalObservers).toBe(true);
  });
});

describe('other files', () => {
  it('needs a name and a date', () => {
    expect(isUsable(columnsOf(['species name', 'date', 'number']))).toBe(true);
    expect(isUsable(columnsOf(['foo', 'date']))).toBe(false);
  });
  it('accepts columns assigned by hand', () => {
    const table = readTable(parseDelimited('what;when\nPica pica;2026-05-01\n'))!;
    expect(table.origin).toBe('other');
    expect(parseTable(table, { sci: 0, date: 1 }).rows).toHaveLength(1);
  });
});

describe('matchNames', () => {
  const hit = (term: string, lang: string, taxonId: string, rank = 'species'): NameHit => ({
    term,
    lang,
    taxonId,
    rank,
  });
  const hits = [
    hit('motacilla alba', 'la', 'alba'),
    hit('merle noir', 'fr', 'merula'),
    hit('grive', 'fr', 'a'),
    hit('grive', 'fr', 'b'),
  ];
  const rows = [
    { sci: 'Motacilla alba unknownii', name: null },
    { sci: null, name: 'Merle noir' },
    { sci: null, name: 'Grive' },
    { sci: 'Parus oldname', name: null },
  ];
  it('falls back to the species, then the common name, and never guesses', () => {
    expect(termsOf(rows)).toContain('motacilla alba');
    expect(matchNames(rows, hits, new Map([['Parus oldname', 'mapped']]))).toEqual(
      new Map([
        ['Motacilla alba unknownii', 'alba'],
        ['Merle noir', 'merula'],
        ['Parus oldname', 'mapped'],
      ]),
    );
  });
});

describe('planImport', () => {
  const file = read(EBIRD);
  const taxa = new Map([['Turdus merula', 'merula']]);
  const plan = (existing: Parameters<typeof planImport>[4]) =>
    planImport(file.rows, 'ebird', taxa, (id) => id, existing);
  it('splits new, duplicate and unmatched', () => {
    const p = plan([]);
    expect(p.fresh).toHaveLength(1);
    expect(p.unmatched.map((u) => u.key)).toEqual(['Anas platyrhynchos', 'Larus argentatus']);
  });
  it('finds the same sighting logged in the app or imported before', () => {
    const base = { speciesId: 'merula', lat: 50.63, lon: 5.57 };
    const app = { ...base, observedAt: '2026-05-01T09:00:00+02:00', origin: 'app' };
    expect(plan([{ ...app, externalId: null }]).duplicates).toHaveLength(1);
    const before = { ...app, origin: 'ebird', observedAt: '2020-01-01' };
    expect(plan([{ ...before, externalId: 'S1:Turdus merula' }]).duplicates).toHaveLength(1);
    expect(plan([{ ...app, origin: 'ebird', externalId: 'S9' }]).fresh).toHaveLength(1);
  });
  it('drops a line the file repeats', () => {
    const p = planImport([file.rows[0]!, file.rows[0]!], 'ebird', taxa, (id) => id, []);
    expect([p.fresh.length, p.duplicates.length]).toEqual([1, 1]);
  });
});

describe('exports', () => {
  const row: ExportRow = {
    sci: 'Turdus merula',
    nameFr: 'Merle noir',
    nameEn: 'Common Blackbird',
    observedAt: '2026-05-01T08:12:00+02:00',
    lat: 50.63,
    lon: 5.57,
    countryId: 'BE',
    country: 'Belgique',
    region: 'Liège',
    count: 2,
    countPresent: false,
    sex: null,
    age: null,
    behavior: null,
    breedingCode: null,
    certainty: 'certain',
    heardOnly: false,
    isEscape: false,
    notes: 'chante, "fort"\nau parc',
    origin: 'app',
    externalId: null,
  };
  it('writes a CSV the app itself can read back', () => {
    const file = read(journalCsv([row]).slice(1));
    expect(file.rows[0]).toMatchObject({
      sci: 'Turdus merula',
      observedAt: '2026-05-01T08:12:00',
      count: 2,
      notes: 'chante, "fort"\nau parc',
    });
  });
  it('reads back how certain a sighting is', () => {
    const levels = ['certain', 'probable', 'possible'];
    const file = read(journalCsv(levels.map((certainty) => ({ ...row, certainty }))).slice(1));
    expect(file.rows.map((r) => r.certainty)).toEqual(levels);
  });
  it('reads back that a bird was only heard', () => {
    const file = read(journalCsv([row, { ...row, heardOnly: true }]).slice(1));
    expect(file.rows.map((r) => r.heardOnly)).toEqual([false, true]);
  });
  it('writes 19 plain columns for eBird and leaves out what it should', () => {
    const out = ebirdCsv([row, { ...row, certainty: 'possible' }, { ...row, origin: 'ebird' }]);
    expect(out).toMatchObject({ rows: 1, leftOut: 2 });
    const cells = out.files[0]!.trim().split(',');
    expect(cells).toHaveLength(19);
    expect(cells.slice(0, 4)).toEqual(['Common Blackbird', 'Turdus', 'merula', '2']);
    expect(cells.slice(8, 13)).toEqual(['05/01/2026', '08:12', '', 'BE', 'Incidental']);
    expect(out.files[0]).not.toContain('"');
  });
});
