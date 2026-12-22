import type { Columns, Field, ImportOrigin, Table } from './formats';

export type Skip =
  /** No date we can read. */
  | 'date'
  /** No species name at all. */
  | 'name'
  /** "Larus sp.", "marila/affinis", hybrids: not one species. */
  | 'notSpecies'
  /** A count of zero: the species was looked for and not found. */
  | 'absence'
  /** Reported by the user on someone else's behalf. */
  | 'secondHand';

export interface ParsedRow {
  line: number;
  /** Cleaned Latin name, or null when the file has none. */
  sci: string | null;
  name: string | null;
  /** Wall-clock time without an offset ("2026-05-01T08:12:00"), or the date alone. */
  observedAt: string;
  lat: number | null;
  lon: number | null;
  count: number | null;
  countPresent: boolean;
  sex: string | null;
  age: string | null;
  behavior: string | null;
  breedingCode: string | null;
  notes: string | null;
  place: string | null;
  certainty: 'certain' | 'probable' | 'possible';
  isEscape: boolean;
  heardOnly: boolean;
  externalId: string | null;
}

export interface ParsedFile {
  origin: ImportOrigin;
  rows: ParsedRow[];
  skipped: { line: number; reason: Skip; text: string }[];
  /** More than one observer in the file: some sightings may not be the user's. */
  severalObservers: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

function validDate(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (y < 1800 || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export type DateOrder = 'dmy' | 'mdy';

/** "2026-05-01", "01.05.2026", "01/05/2026" or, for US-style files, "05/01/2026". */
export function parseDate(raw: string, order: DateOrder): string | null {
  const s = raw.trim();
  const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?=$|[T ])/);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const other = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?=$|[T ,])/);
  if (!other) return null;
  const [a, b, y] = [Number(other[1]), Number(other[2]), Number(other[3])];
  return order === 'mdy' ? validDate(y, a, b) : validDate(y, b, a);
}

/** "08:12", "8h12", "08:12 PM"; a bare hour is completed by its own minutes column. */
export function parseTime(raw: string, minute = ''): string | null {
  const s = raw.trim();
  const m =
    s.match(/^(\d{1,2})\s*[:hH]\s*(\d{2})(?::\d{2}(?:\.\d+)?)?\s*([AaPp][Mm])?$/) ??
    s.match(/^(\d{1,2})$/);
  if (!m) return null;
  let h = Number(m[1]);
  const mi = m[2] !== undefined ? Number(m[2]) : minute.trim() === '' ? NaN : Number(minute);
  const half = m[3]?.toLowerCase();
  if (half === 'pm' && h < 12) h += 12;
  if (half === 'am' && h === 12) h = 0;
  return h < 24 && mi >= 0 && mi < 60 ? `${pad(h)}:${pad(mi)}:00` : null;
}

export function parseNumber(raw: string): number | null {
  const s = raw.trim().replace(/[\s  ]/g, '');
  if (!/^[-+]?\d+([.,]\d+)?$/.test(s)) return null;
  return Number(s.replace(',', '.'));
}

/**
 * Day-first unless the file itself says otherwise: some "xx/yy/zzzz" with yy above 12, and none
 * with xx above 12.
 */
export function dateOrder(dates: string[]): DateOrder {
  let monthFirst = false;
  for (const d of dates) {
    const m = d.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{4}/);
    if (!m) continue;
    if (Number(m[1]) > 12) return 'dmy';
    if (Number(m[2]) > 12) monthFirst = true;
  }
  return monthFirst ? 'mdy' : 'dmy';
}

export interface CleanName {
  sci: string;
  escape: boolean;
}

/**
 * The Latin name without eBird's qualifiers: "Larus argentatus [argentatus Group]" is the species,
 * "(Domestic type)" a bird that is not wild. Null when the name covers no single species.
 */
export function cleanSci(raw: string): CleanName | null {
  const escape = /\((domestic type|type domestique)\)/i.test(raw);
  const s = raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = s.split(' ');
  // "Motacilla alba alba/dukhunensis" is still one species.
  if (words.length === 3 && words[2]!.includes('/')) words.pop();
  if (
    words.length < 2 ||
    words.some((w) => /[/]|^(x|×|sp\.?|spp\.?|ssp\.?|indet\.?)$/i.test(w)) ||
    !/^[A-Z][a-z-]+$/.test(words[0]!) ||
    !/^[a-z-]+$/.test(words[1]!)
  ) {
    return null;
  }
  // A third word is a subspecies, unless it is an author's name.
  const kept = /^[a-z-]+$/.test(words[2] ?? '') ? 3 : 2;
  return { sci: words.slice(0, kept).join(' '), escape };
}

const YES = /^(1|true|yes|y|oui|o|ja|j|vrai|x)$/i;
const isYes = (s: string) => YES.test(s.trim());

/** Other sites say whether it is uncertain; our own export says how certain it is. */
function certaintyOf(s: string): ParsedRow['certainty'] {
  if (s === 'probable' || s === 'possible') return s;
  return isYes(s) ? 'possible' : 'certain';
}

/** Turns a table into sightings; every row left out is reported with its reason. */
export function parseTable(table: Table, columns: Columns = table.columns): ParsedFile {
  const cell = (row: string[], f: Field) => {
    const i = columns[f];
    return i === undefined ? '' : (row[i] ?? '').trim();
  };
  const order = dateOrder(table.rows.map((r) => cell(r, 'date')));
  const observers = new Set<string>();
  const rows: ParsedRow[] = [];
  const skipped: ParsedFile['skipped'] = [];

  table.rows.forEach((r, i) => {
    const line = table.firstLine + i;
    const rawSci = cell(r, 'sci');
    const name = cell(r, 'name');
    const skip = (reason: Skip) =>
      skipped.push({ line, reason, text: name || rawSci || cell(r, 'date') });

    if (!rawSci && !name) return skip('name');
    const rawDate = cell(r, 'date');
    const day = parseDate(rawDate, order);
    if (!day) return skip('date');
    if (isYes(cell(r, 'secondHand'))) return skip('secondHand');

    const sign = cell(r, 'countSign');
    const rawCount = cell(r, 'count');
    const uncounted = /^(x|\*|non compt[ée]|not counted|present|présent)$/i;
    const number = parseNumber(rawCount);
    const present = uncounted.test(rawCount) || uncounted.test(sign);
    if (number === 0 && !present) return skip('absence');

    const clean = rawSci ? cleanSci(rawSci) : null;
    if (rawSci && !clean) return skip('notSpecies');
    if (!rawSci && /\bsp\.|\/| x /i.test(name)) return skip('notSpecies');

    const observer = cell(r, 'observer');
    if (observer) observers.add(observer);

    const time = parseTime(
      cell(r, 'time') || (rawDate.match(/[T ](\d{1,2}:\d{2})/)?.[1] ?? ''),
      cell(r, 'minute'),
    );
    const lat = parseNumber(cell(r, 'lat'));
    const lon = parseNumber(cell(r, 'lon'));
    const placed =
      lat != null &&
      lon != null &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180 &&
      !(lat === 0 && lon === 0);
    const id = cell(r, 'id');
    const approximate = /^(>|≥|~|≈|environ|minimum|estimation)$/i.test(sign);
    const notes = [
      cell(r, 'notes'),
      cell(r, 'privateNotes'),
      cell(r, 'details'),
      approximate && number != null ? `${sign} ${number}` : '',
    ].filter(Boolean);

    rows.push({
      line,
      sci: clean?.sci ?? null,
      name: name || null,
      observedAt: time ? `${day}T${time}` : day,
      lat: placed ? lat : null,
      lon: placed ? lon : null,
      count: !present && number != null && number > 0 ? Math.round(number) : null,
      countPresent: present,
      sex: cell(r, 'sex') || null,
      age: cell(r, 'age') || null,
      behavior: cell(r, 'behavior') || null,
      breedingCode: cell(r, 'breedingCode') || null,
      notes: notes.join('\n') || null,
      place: cell(r, 'place') || null,
      certainty: certaintyOf(cell(r, 'uncertain')),
      isEscape: (clean?.escape ?? false) || isYes(cell(r, 'escape')),
      heardOnly: isYes(cell(r, 'heardOnly')),
      // An eBird submission is a whole checklist, so its id needs the species to be unique.
      externalId: !id ? null : table.origin === 'ebird' ? `${id}:${rawSci || name}` : id,
    });
  });
  return { origin: table.origin, rows, skipped, severalObservers: observers.size > 1 };
}
