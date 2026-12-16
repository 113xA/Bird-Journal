import { type DuplicateCandidate, isDuplicate } from '../duplicates/duplicates';
import type { ImportOrigin } from './formats';
import type { ParsedRow } from './parse';

/** The name a row is matched and remembered by: Latin first, else the common name. */
export const nameKey = (r: Pick<ParsedRow, 'sci' | 'name'>): string => r.sci ?? r.name ?? '';

export interface MatchedRow extends ParsedRow {
  taxonId: string;
}

export interface UnmatchedName {
  key: string;
  sci: string | null;
  name: string | null;
  rows: number;
}

export interface ImportPlan {
  fresh: MatchedRow[];
  duplicates: MatchedRow[];
  unmatched: UnmatchedName[];
}

/** Sorts rows into new sightings, ones the journal already has, and names still to be mapped. */
export function planImport(
  rows: ParsedRow[],
  origin: ImportOrigin,
  taxonOf: ReadonlyMap<string, string>,
  speciesOf: (taxonId: string) => string,
  existing: DuplicateCandidate[],
): ImportPlan {
  const dayKey = (c: DuplicateCandidate) => `${c.speciesId}|${c.observedAt.slice(0, 10)}`;
  const byDay = new Map<string, DuplicateCandidate[]>();
  const byId = new Set<string>();
  for (const e of existing) {
    byDay.set(dayKey(e), [...(byDay.get(dayKey(e)) ?? []), e]);
    if (e.externalId && e.origin === origin) byId.add(e.externalId);
  }

  const plan: ImportPlan = { fresh: [], duplicates: [], unmatched: [] };
  const unmatched = new Map<string, UnmatchedName>();
  const inFile = new Set<string>();
  for (const r of rows) {
    const key = nameKey(r);
    const taxonId = taxonOf.get(key);
    if (!taxonId) {
      const u = unmatched.get(key) ?? { key, sci: r.sci, name: r.name, rows: 0 };
      u.rows++;
      unmatched.set(key, u);
      continue;
    }
    const row: MatchedRow = { ...r, taxonId };
    const candidate: DuplicateCandidate = {
      speciesId: speciesOf(taxonId),
      observedAt: r.observedAt,
      lat: r.lat,
      lon: r.lon,
      origin,
      externalId: r.externalId,
    };
    // Two sightings of one species on one day in the same file are both real, unless the file
    // repeats the very same line.
    const self =
      r.externalId ?? JSON.stringify([taxonId, r.observedAt, r.lat, r.lon, r.count, r.notes]);
    const known =
      inFile.has(self) ||
      (r.externalId != null && byId.has(r.externalId)) ||
      (byDay.get(dayKey(candidate)) ?? []).some((e) => isDuplicate(candidate, e));
    inFile.add(self);
    (known ? plan.duplicates : plan.fresh).push(row);
  }
  plan.unmatched = [...unmatched.values()].sort(
    (a, b) => b.rows - a.rows || a.key.localeCompare(b.key),
  );
  return plan;
}
