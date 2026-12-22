import { normalizeName } from '../search/normalize';

export type ImportOrigin = 'ebird' | 'faune_france' | 'observation_org' | 'other';

/** What a column can hold. */
export type Field =
  | 'id'
  | 'sci'
  | 'name'
  | 'date'
  | 'time'
  | 'minute'
  | 'lat'
  | 'lon'
  | 'count'
  | 'countSign'
  | 'sex'
  | 'age'
  | 'details'
  | 'behavior'
  | 'breedingCode'
  | 'notes'
  | 'privateNotes'
  | 'place'
  | 'secondHand'
  | 'uncertain'
  | 'escape'
  | 'heardOnly'
  | 'observer';

/** Column index per field. */
export type Columns = Partial<Record<Field, number>>;

/** Fields a user can assign by hand when a file is not recognised. */
export const MAPPABLE: Field[] = [
  'sci',
  'name',
  'date',
  'time',
  'lat',
  'lon',
  'count',
  'place',
  'notes',
];

/**
 * Known headers, normalised. Sources: eBird "Download My Data"; the Faune-France export guide
 * (March 2020, appendix 1) plus the constant names Biolovision writes as an optional second header
 * line. Observation.org publishes no column list, so its usual labels are only guesses: when they
 * do not match, the user assigns the columns.
 */
const HEADERS: Record<Field, string[]> = {
  id: ['Submission ID', 'Ref', 'UUID', 'ID_SIGHTING', 'id', 'observation id'],
  sci: [
    'Scientific Name',
    'Nom latin',
    'LATIN_SPECIES',
    'Nom scientifique',
    'species scientific name',
    'wetenschappelijke naam',
  ],
  name: [
    'Common Name',
    'Nom espèce',
    'NAME_SPECIES',
    'Nom vernaculaire',
    'Nom français',
    'Espèce',
    'species',
    'species name',
    'soort',
    'naam',
    'name',
  ],
  date: ['Date', 'Observation date', 'Date observation', 'datum'],
  time: ['Time', 'Heure de début', 'Heure début', 'Horaire', 'Heure', 'Start time', 'tijd'],
  minute: ['Minute de début'],
  lat: ['Latitude', 'Lat (WGS84)', 'COORD_LAT', 'lat', 'decimalLatitude'],
  lon: ['Longitude', 'Long (WGS84)', 'COORD_LON', 'lng', 'lon', 'long', 'decimalLongitude'],
  count: ['Count', 'Nombre', 'TOTAL_COUNT', 'number', 'aantal', 'Effectif'],
  countSign: ['Estimation', 'ESTIMATION_CODE'],
  sex: ['Sex', 'Sexe', 'geslacht'],
  age: ['Age', 'life stage', 'stage', 'Stade', 'kleed'],
  details: ['Détails', 'DETAIL'],
  behavior: ['Comportement', 'activity', 'Activité', 'gedrag', 'behaviour', 'behavior'],
  breedingCode: ['Breeding Code', 'Code atlas', 'ATLAS_CODE'],
  notes: [
    'Observation Details',
    'Species Comments',
    'Remarque',
    'COMMENT',
    'notes',
    'remarks',
    'Remarques',
    'Commentaire',
    'toelichting',
  ],
  privateNotes: ['Remarque privée', 'PRIVATE_COMMENT'],
  place: ['Location', 'Lieu-dit', 'PLACE', 'Lieu', 'Site', 'locatie', 'gebied', 'location name'],
  secondHand: ['Donnée de seconde main', 'SECOND_HAND'],
  uncertain: ['uncertain', 'unsure', 'is uncertain', 'Incertain', 'onzeker', 'Certainty'],
  escape: ['escape', 'is escape', 'Échappé', 'ontsnapt'],
  heardOnly: ['Heard Only'],
  observer: ['Nom', 'ID universel observateur', 'observer', 'waarnemer'],
};

const FIELD_OF = new Map(
  (Object.entries(HEADERS) as [Field, string[]][]).flatMap(([field, names]) =>
    names.map((n, rank) => [normalizeName(n), { field, rank }] as const),
  ),
);

/** Maps headers to fields; when two columns claim a field, the better-known label wins. */
export function columnsOf(header: string[]): Columns {
  const best = new Map<Field, { index: number; rank: number }>();
  header.forEach((h, index) => {
    const hit = FIELD_OF.get(normalizeName(h));
    if (!hit) return;
    const current = best.get(hit.field);
    if (!current || hit.rank < current.rank) best.set(hit.field, { index, rank: hit.rank });
  });
  return Object.fromEntries([...best].map(([f, b]) => [f, b.index]));
}

export interface Table {
  header: string[];
  rows: string[][];
  columns: Columns;
  origin: ImportOrigin;
  /** Line number in the file of rows[0], counting from 1 and ignoring blank lines. */
  firstLine: number;
}

/** True when the columns are enough to import: a name and a date. */
export const isUsable = (c: Columns) => (c.sci ?? c.name) !== undefined && c.date !== undefined;

const known = (row: string[]) => Object.keys(columnsOf(row)).length;

/**
 * Finds the header, which service wrote the file, and the data rows. A Biolovision file may carry
 * a second header line with constant names; it is not data.
 */
export function readTable(rows: string[][]): Table | null {
  const header = rows[0];
  if (!header || rows.length < 2) return null;
  const second = rows[1]!;
  const twoHeaders = known(second) >= 3 && known(header) >= 1;
  const columns = { ...(twoHeaders ? columnsOf(second) : {}), ...columnsOf(header) };
  const has = (h: string) => [header, ...(twoHeaders ? [second] : [])].some((r) => r.includes(h));
  const origin: ImportOrigin =
    has('Submission ID') && has('Taxonomic Order')
      ? 'ebird'
      : has('Nom latin') || has('LATIN_SPECIES') || has('ID_SIGHTING')
        ? 'faune_france'
        : 'other';
  const skip = twoHeaders ? 2 : 1;
  return { header, rows: rows.slice(skip), columns, origin, firstLine: skip + 1 };
}
