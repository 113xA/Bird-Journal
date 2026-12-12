import { normalizeName } from '../../../src/domain/search/normalize.ts';

export type Cell = string | number | boolean | Date | null;

export interface TaxonRow {
  id: string;
  sci: string;
  nameFr: string | null;
  nameEn: string | null;
  orderSci: string;
  familySci: string;
  sortOrder: number;
}

/** Stable taxon id from the scientific name: "Dryocopus martius" -> "dryocopus_martius". */
export function taxonId(sci: string): string {
  return normalizeName(sci).replace(/ /g, '_');
}

const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const text = (c: Cell | undefined): string | null => {
  const s = c == null ? '' : String(c).trim();
  return s === '' ? null : s;
};

/**
 * Parses the IOC multilingual sheet. Header row: seq, Order, Family, IOC_<version>, English,
 * <languages…>. One row per species.
 */
export function parseIocMultilingual(rows: Cell[][]): { version: string; taxa: TaxonRow[] } {
  const header = rows[0]?.map((c) => String(c ?? '').trim()) ?? [];
  const col = (name: string) => {
    const i = header.findIndex((h) => h.toLowerCase() === name.toLowerCase());
    if (i < 0) throw new Error(`IOC sheet: missing column "${name}"`);
    return i;
  };
  const sciCol = header.findIndex((h) => /^IOC_/.test(h));
  if (sciCol < 0) throw new Error('IOC sheet: missing IOC_<version> column');
  const [seq, order, family, en, fr] = ['seq', 'Order', 'Family', 'English', 'French'].map(col);

  const taxa: TaxonRow[] = [];
  for (const r of rows.slice(1)) {
    const sci = text(r[sciCol]);
    if (!sci) continue;
    taxa.push({
      id: taxonId(sci),
      sci,
      nameFr: text(r[fr!]),
      nameEn: text(r[en!]),
      orderSci: titleCase(text(r[order!]) ?? ''),
      familySci: text(r[family!]) ?? '',
      sortOrder: Number(r[seq!]),
    });
  }
  return { version: header[sciCol]!.replace(/^IOC_/, ''), taxa };
}
