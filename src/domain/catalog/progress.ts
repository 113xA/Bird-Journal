import { countableSpecies, type Sighting, type TaxonLookup } from '../lifelist/lifelist';

export interface PlacedSighting extends Sighting {
  continentId: string | null;
  countryId: string | null;
  admin1Id: string | null;
  admin2Id: string | null;
}

/** "WP" is virtual: a sighting is in it when its country belongs to the WP country set. */
export function inRegion(s: PlacedSighting, regionId: string, wpCountries: Set<string>): boolean {
  if (regionId === 'WP') return s.countryId != null && wpCountries.has(s.countryId);
  return [s.continentId, s.countryId, s.admin1Id, s.admin2Id].includes(regionId);
}

/** Countable species seen in a region, optionally in one year. */
export function speciesSeenIn(
  sightings: PlacedSighting[],
  regionId: string | null,
  year: number | null,
  lookup: TaxonLookup,
  wpCountries: Set<string>,
): Set<string> {
  const out = new Set<string>();
  for (const s of sightings) {
    if (year != null && !s.observedAt.startsWith(String(year))) continue;
    if (regionId != null && !inRegion(s, regionId, wpCountries)) continue;
    const sp = countableSpecies(s, lookup);
    if (sp) out.add(sp);
  }
  return out;
}

/** Countable species seen in each of several regions, keyed by region id. */
export function speciesSeenByRegion(
  sightings: PlacedSighting[],
  regionIds: string[],
  year: number | null,
  lookup: TaxonLookup,
  wpCountries: Set<string>,
): Map<string, Set<string>> {
  return new Map(
    regionIds.map((id) => [id, speciesSeenIn(sightings, id, year, lookup, wpCountries)]),
  );
}

/** Flattens per-region seen sets into [regionId, taxonId] pairs, e.g. for a checklist lookup. */
export function seenPairs(seenByRegion: Map<string, Set<string>>): [string, string][] {
  return [...seenByRegion].flatMap(([regionId, ids]) =>
    [...ids].map((taxonId): [string, string] => [regionId, taxonId]),
  );
}

export interface ChecklistItem {
  taxonId: string;
  status: string;
  scarcity: number;
}

export interface Progress {
  seen: string[];
  missing: string[];
  total: number;
  /** Seen species not on the (filtered) checklist, e.g. vagrants when they are excluded. */
  extra: string[];
}

/** Progress against a checklist. Vagrants count only when included. */
export function progress(
  checklist: ChecklistItem[],
  seen: Set<string>,
  includeVagrants: boolean,
): Progress {
  const list = checklist.filter((c) => includeVagrants || c.status !== 'vagrant');
  const onList = new Set(list.map((c) => c.taxonId));
  const byScarcity = [...list].sort((a, b) => a.scarcity - b.scarcity);
  return {
    seen: byScarcity.filter((c) => seen.has(c.taxonId)).map((c) => c.taxonId),
    missing: byScarcity.filter((c) => !seen.has(c.taxonId)).map((c) => c.taxonId),
    total: list.length,
    extra: [...seen].filter((id) => !onList.has(id)),
  };
}
