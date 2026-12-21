export type Certainty = 'certain' | 'probable' | 'possible';

export interface Sighting {
  id: string;
  taxonId: string | null;
  observedAt: string; // ISO 8601
  certainty: Certainty;
  isEscape: boolean;
  deletedAt: string | null;
}

export interface TaxonRank {
  rank: string;
  parentId: string | null;
}

/**
 * `observedAt` of a sighting whose date was not remembered: seen in the past, date unknown.
 * It sorts before every dated sighting. Never shown, never used to make up a date.
 */
export const UNDATED = '';

/** True when the sighting has a known date (not {@link UNDATED}). */
export function isDated(s: { observedAt: string }): boolean {
  return s.observedAt !== UNDATED;
}

export type TaxonLookup = (taxonId: string) => TaxonRank | undefined;

/** Species a sighting counts for: subspecies roll up to their species. */
export function speciesOf(taxonId: string, lookup: TaxonLookup): string | null {
  const t = lookup(taxonId);
  if (!t) return null;
  if (t.rank === 'species') return taxonId;
  return t.parentId && lookup(t.parentId)?.rank === 'species' ? t.parentId : null;
}

/** Countable: resolves to a species, not "possible", not an escape, not deleted. */
export function countableSpecies(s: Sighting, lookup: TaxonLookup): string | null {
  if (s.deletedAt || s.isEscape || s.certainty === 'possible' || !s.taxonId) return null;
  return speciesOf(s.taxonId, lookup);
}

export interface LifeListEntry {
  /** Ring number: 1 for the first species ever recorded. */
  ring: number;
  speciesId: string;
  first: Sighting;
  count: number;
}

/** First countable sighting per species, in date order (ties broken by id for stability). */
export function lifeList(sightings: Sighting[], lookup: TaxonLookup): LifeListEntry[] {
  const sorted = [...sightings].sort(
    (a, b) => a.observedAt.localeCompare(b.observedAt) || a.id.localeCompare(b.id),
  );
  const bySpecies = new Map<string, { first: Sighting; count: number }>();
  for (const s of sorted) {
    const sp = countableSpecies(s, lookup);
    if (!sp) continue;
    const e = bySpecies.get(sp);
    if (e) e.count++;
    else bySpecies.set(sp, { first: s, count: 1 });
  }
  return [...bySpecies].map(([speciesId, e], i) => ({ ring: i + 1, speciesId, ...e }));
}

/**
 * True when this sighting adds a new species to the list (a "lifer"): no other countable
 * sighting of that species exists, whatever its date. A backdated sighting of a species
 * already on the list is not a lifer (it may still take over as the first-seen entry).
 */
export function isLifer(candidate: Sighting, others: Sighting[], lookup: TaxonLookup): boolean {
  const sp = countableSpecies(candidate, lookup);
  if (!sp) return false;
  return !others.some((o) => o.id !== candidate.id && countableSpecies(o, lookup) === sp);
}
