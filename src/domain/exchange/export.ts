import { isDated } from '../lifelist/lifelist';
import { csvLine } from './csv';

export interface ExportRow {
  sci: string | null;
  nameFr: string | null;
  nameEn: string | null;
  observedAt: string;
  lat: number | null;
  lon: number | null;
  countryId: string | null;
  country: string | null;
  region: string | null;
  count: number | null;
  countPresent: boolean;
  sex: string | null;
  age: string | null;
  behavior: string | null;
  breedingCode: string | null;
  certainty: string;
  heardOnly: boolean;
  isEscape: boolean;
  notes: string | null;
  origin: string;
  externalId: string | null;
}

const HEADER = [
  'Scientific Name',
  'Nom français',
  'English Name',
  'Date',
  'Time',
  'Latitude',
  'Longitude',
  'Country',
  'Region',
  'Count',
  'Sex',
  'Age',
  'Behaviour',
  'Breeding Code',
  'Certainty',
  'Heard Only',
  'Escape',
  'Notes',
  'Origin',
  'Origin ID',
];

const yesNo = (b: boolean) => (b ? 'yes' : 'no');
const timeOf = (iso: string) => iso.slice(11, 16);

/** Everything, for a spreadsheet. The byte order mark makes Excel read the accents. */
export function journalCsv(rows: ExportRow[]): string {
  const lines = rows.map((r) =>
    csvLine([
      r.sci,
      r.nameFr,
      r.nameEn,
      r.observedAt.slice(0, 10),
      timeOf(r.observedAt),
      r.lat,
      r.lon,
      r.country,
      r.region,
      r.countPresent ? 'X' : r.count,
      r.sex,
      r.age,
      r.behavior,
      r.breedingCode,
      r.certainty,
      yesNo(r.heardOnly),
      yesNo(r.isEscape),
      r.notes,
      r.origin,
      r.externalId,
    ]),
  );
  return `﻿${[csvLine(HEADER), ...lines].join('\r\n')}\r\n`;
}

/** eBird refuses files over 1 MB. */
export const EBIRD_MAX_BYTES = 1_000_000;

// eBird allows neither quotes nor line breaks; commas would need quotes.
const plain = (s: string | null, max: number) =>
  (s ?? '')
    .replace(/[",\s]+/g, ' ')
    .trim()
    .slice(0, max);

/**
 * eBird's "Record Format" (19 columns, no header; eBird appendix A). Only dated, certain sightings
 * with a species go in, as incidental records; those that came from eBird stay out.
 */
export function ebirdCsv(rows: ExportRow[]): { files: string[]; rows: number; leftOut: number } {
  const kept = rows.filter(
    (r) => isDated(r) && r.sci && r.certainty === 'certain' && r.origin !== 'ebird',
  );
  const lines = kept.map((r) => {
    const [genus, species] = r.sci!.split(' ');
    const [y, m, d] = r.observedAt.slice(0, 10).split('-');
    const place =
      r.lat != null && r.lon != null
        ? `${r.region ?? r.country ?? ''} ${r.lat.toFixed(4)} ${r.lon.toFixed(4)}`
        : (r.region ?? r.country ?? 'Bird Journal');
    return [
      plain(r.nameEn, 128),
      genus,
      species,
      r.count ?? 'X',
      plain(r.notes, 4000),
      plain(place, 254),
      r.lat ?? '',
      r.lon ?? '',
      `${m}/${d}/${y}`,
      timeOf(r.observedAt),
      '', // state: ours are ISO codes, eBird's differ for some countries
      r.countryId ?? '',
      'Incidental',
      1,
      '',
      'N',
      '',
      '',
      '',
    ].join(',');
  });
  const files: string[] = [];
  let current = '';
  for (const line of lines) {
    // Up to 3 bytes per UTF-16 unit, so this never exceeds the limit.
    if (current && (current.length + line.length + 2) * 3 > EBIRD_MAX_BYTES) {
      files.push(current);
      current = '';
    }
    current += `${line}\r\n`;
  }
  if (current) files.push(current);
  return { files, rows: kept.length, leftOut: rows.length - kept.length };
}
