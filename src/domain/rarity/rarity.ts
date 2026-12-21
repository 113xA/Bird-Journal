import { countableSpecies, type Sighting, type TaxonLookup } from '../lifelist/lifelist';

export type Residence =
  'resident' | 'breeder' | 'seasonal' | 'winterer' | 'migrant' | 'present' | 'vagrant';

/** A species in one region's checklist (pipeline, GBIF records since 2000). */
export interface CountryEntry {
  status: Residence | null;
  /** Rank-based: 0 = most recorded species in the region, 1 = least. */
  scarcity: number;
  /** The rarity score there, 0–100 (score.ts). Null when no home is known. */
  rarity: number | null;
  /** The species lives there: a normal share of the bird records. */
  atHome: boolean;
  /** Nearest country where it does, when not at home. Neighbors are at 0 km. */
  homeId: string | null;
  homeKm: number | null;
}

/**
 * A country's checklist, or null when the reference data has none for it (then rarity is not
 * available for sightings there).
 */
export type CountryChecklist = ReadonlyMap<string, CountryEntry> | null;

export interface Rarity {
  /** 0–100. */
  score: number;
  /** What sets the score, for the "why" line. */
  reason: 'scarcity' | 'distance';
  status: Residence;
  homeId: string | null;
  homeKm: number | null;
}

export const THREATENED = new Set(['VU', 'EN', 'CR']);

/** Rarity of one species in one country, or null when not available. */
export function rarityIn(speciesId: string, country: CountryChecklist): Rarity | null {
  const entry = country?.get(speciesId);
  if (!entry || entry.rarity == null) return null;
  const { rarity: score, atHome, homeId, homeKm } = entry;
  return {
    score,
    reason: !atHome && homeId && score > Math.round(entry.scarcity * 100) ? 'distance' : 'scarcity',
    status: entry.status ?? 'present',
    homeId,
    homeKm,
  };
}

export interface CountrySighting extends Sighting {
  countryId: string | null;
}

export interface RareSpecies {
  speciesId: string;
  /** The sighting with the highest rarity: the species ranks by it. */
  sighting: CountrySighting;
  rarity: Rarity;
}

/** Rarity of one sighting, or null (not countable, no country, or no checklist). */
export function sightingRarity(
  s: CountrySighting,
  lookup: TaxonLookup,
  checklists: ReadonlyMap<string, CountryChecklist>,
): { speciesId: string; rarity: Rarity } | null {
  const speciesId = countableSpecies(s, lookup);
  if (!speciesId || !s.countryId) return null;
  const rarity = rarityIn(speciesId, checklists.get(s.countryId) ?? null);
  return rarity ? { speciesId, rarity } : null;
}

/**
 * Species ranked by their rarest sighting, highest first. Ties go to the earlier sighting.
 * Species without any rated sighting are left out.
 */
export function rarestSpecies(
  sightings: CountrySighting[],
  lookup: TaxonLookup,
  checklists: ReadonlyMap<string, CountryChecklist>,
): RareSpecies[] {
  const best = new Map<string, RareSpecies>();
  for (const s of sightings) {
    const r = sightingRarity(s, lookup, checklists);
    if (!r) continue;
    const prev = best.get(r.speciesId);
    if (
      !prev ||
      r.rarity.score > prev.rarity.score ||
      (r.rarity.score === prev.rarity.score && s.observedAt < prev.sighting.observedAt)
    )
      best.set(r.speciesId, { speciesId: r.speciesId, sighting: s, rarity: r.rarity });
  }
  return [...best.values()].sort(
    (a, b) =>
      b.rarity.score - a.rarity.score || a.sighting.observedAt.localeCompare(b.sighting.observedAt),
  );
}
