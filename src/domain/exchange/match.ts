import { normalizeName } from '../search/normalize';
import { nameKey } from './plan';
import type { ParsedRow } from './parse';

/** A name known to the reference, as stored for search. */
export interface NameHit {
  term: string;
  lang: string;
  taxonId: string;
  rank: string;
}

/** "Motacilla alba yarrellii" -> "motacilla alba": what to fall back on for an unknown subspecies. */
const speciesPart = (sci: string) => sci.split(' ').slice(0, 2).join(' ');

/** Every normalised name worth looking up for these rows. */
export function termsOf(rows: Pick<ParsedRow, 'sci' | 'name'>[]): string[] {
  const terms = new Set<string>();
  for (const r of rows) {
    if (r.sci) terms.add(normalizeName(r.sci)).add(normalizeName(speciesPart(r.sci)));
    if (r.name) terms.add(normalizeName(r.name));
  }
  return [...terms].filter(Boolean);
}

/**
 * Matches names to taxa: Latin name, then its species part, then the common name. A name shared by
 * several taxa is left unmatched rather than guessed.
 */
export function matchNames(
  rows: Pick<ParsedRow, 'sci' | 'name'>[],
  hits: NameHit[],
  mappings: ReadonlyMap<string, string>,
): Map<string, string> {
  const latin = new Map<string, NameHit[]>();
  const common = new Map<string, NameHit[]>();
  for (const h of hits) {
    const into = h.lang === 'la' ? latin : common;
    into.set(h.term, [...(into.get(h.term) ?? []), h]);
  }
  const only = (found: NameHit[] | undefined): string | null => {
    if (!found) return null;
    const species = new Set(found.filter((h) => h.rank === 'species').map((h) => h.taxonId));
    const pool = species.size > 0 ? species : new Set(found.map((h) => h.taxonId));
    return pool.size === 1 ? [...pool][0]! : null;
  };

  const out = new Map<string, string>();
  for (const r of rows) {
    const key = nameKey(r);
    if (out.has(key)) continue;
    const id =
      mappings.get(key) ??
      (r.sci &&
        (only(latin.get(normalizeName(r.sci))) ??
          only(latin.get(normalizeName(speciesPart(r.sci)))))) ??
      (r.name && only(common.get(normalizeName(r.name))));
    if (id) out.set(key, id);
  }
  return out;
}
