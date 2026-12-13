import { type Cell, taxonId } from './ioc.ts';

export interface AviTaxon {
  id: string;
  rank: 'species' | 'subspecies';
  parentId: string | null;
  sci: string;
  nameEn: string | null;
  /** Other English names (Clements, BirdLife) when they differ, for search and import matching. */
  altNamesEn: string[];
  orderSci: string;
  familySci: string;
  familyEn: string | null;
  sortOrder: number;
  iucn: string | null;
  range: string | null;
  ebirdCode: string | null;
  avibaseId: string | null;
}

const text = (c: Cell | undefined): string | null => {
  const s = c == null ? '' : String(c).trim();
  return s === '' ? null : s;
};

/** "CR (PE)" -> "CR"; anything that is not a Red List code -> null. */
export function iucnFromAviList(value: string | null): string | null {
  const code = value?.match(/^(LC|NT|VU|EN|CR|EW|EX|DD)\b/)?.[1];
  return code ?? null;
}

/** Species declared extinct are left out of the life list (possibly extinct ones stay). */
export function isExtinct(status: string | null): boolean {
  return status != null && /^\(?extinct\)?$/i.test(status.trim());
}

/** Parses the "AviList v2026" sheet of the extended-version workbook. */
export function parseAviList(rows: Cell[][]): AviTaxon[] {
  const header = rows[0]?.map((c) => String(c ?? '').trim()) ?? [];
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`AviList sheet: missing column "${name}"`);
    return i;
  };
  const c = {
    seq: col('#'),
    rank: col('RANK'),
    order: col('ORDER'),
    family: col('FAMILY'),
    sci: col('SCIENTIFIC NAME'),
    en: col('ENGLISH NAME: AVILIST'),
    enClements: col('ENGLISH NAME: CLEMENTS v2026'),
    enBirdLife: col('ENGLISH NAME: BIRDLIFE v10'),
    range: col('RANGE'),
    extinct: col('EXTINCTION STATUS'),
    iucn: col('IUCN RED LIST CATEGORY'),
    ebird: col('SPECIES CODE CORNELL LAB'),
    avibase: col('AVIBASE ID'),
  };

  const familyEn = new Map<string, string>();
  const out: AviTaxon[] = [];
  const kept = new Set<string>();
  for (const r of rows.slice(1)) {
    const rank = text(r[c.rank]);
    const sci = text(r[c.sci]);
    if (!rank || !sci) continue;
    if (rank === 'family') {
      const en = text(r[c.en]);
      if (en) familyEn.set(sci, en);
      continue;
    }
    if (rank !== 'species' && rank !== 'subspecies') continue;
    if (isExtinct(text(r[c.extinct]))) continue;

    const parentId = rank === 'subspecies' ? taxonId(sci.split(' ').slice(0, 2).join(' ')) : null;
    if (parentId && !kept.has(parentId)) continue; // subspecies of an extinct species
    const nameEn = text(r[c.en]);
    const alt = [text(r[c.enClements]), text(r[c.enBirdLife])].filter(
      (n): n is string => n != null && n !== nameEn,
    );
    const familySci = text(r[c.family]) ?? '';
    const t: AviTaxon = {
      id: taxonId(sci),
      rank,
      parentId,
      sci,
      nameEn,
      altNamesEn: [...new Set(alt)],
      orderSci: text(r[c.order]) ?? '',
      familySci,
      familyEn: familyEn.get(familySci) ?? null,
      sortOrder: Number(r[c.seq]),
      iucn: iucnFromAviList(text(r[c.iucn])),
      range: text(r[c.range]),
      ebirdCode: text(r[c.ebird]),
      avibaseId: text(r[c.avibase]),
    };
    if (rank === 'species') kept.add(t.id);
    out.push(t);
  }
  return out;
}

const epithet = (sci: string) => sci.split(' ')[1] ?? '';

/**
 * French names come from IOC 15.2 (AviList has none). Match on the scientific name; if that
 * fails, on the species epithet when exactly one unmatched IOC species in the same family has it
 * (genus moves). Splits and lumps stay without a French name rather than borrowing a wrong one.
 */
export function matchIocNames(
  species: Pick<AviTaxon, 'id' | 'sci' | 'familySci'>[],
  ioc: { sci: string; nameFr: string | null; familySci: string }[],
): Map<string, { iocSci: string; nameFr: string | null }> {
  const bySci = new Map(ioc.map((t) => [t.sci, t]));
  const out = new Map<string, { iocSci: string; nameFr: string | null }>();
  const usedIoc = new Set<string>();
  for (const s of species) {
    const hit = bySci.get(s.sci);
    if (hit) {
      out.set(s.id, { iocSci: hit.sci, nameFr: hit.nameFr });
      usedIoc.add(hit.sci);
    }
  }
  const spare = ioc.filter((t) => !usedIoc.has(t.sci));
  const claims = new Map<string, string[]>(); // IOC sci -> AviList ids wanting it
  for (const s of species) {
    if (out.has(s.id)) continue;
    const cands = spare.filter(
      (t) => epithet(t.sci) === epithet(s.sci) && t.familySci === s.familySci,
    );
    if (cands.length === 1) claims.set(cands[0]!.sci, [...(claims.get(cands[0]!.sci) ?? []), s.id]);
  }
  for (const [iocSci, ids] of claims) {
    if (ids.length === 1) out.set(ids[0]!, { iocSci, nameFr: bySci.get(iocSci)!.nameFr });
  }
  return out;
}
