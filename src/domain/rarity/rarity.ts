import { countableSpecies, type Sighting, type TaxonLookup } from '../lifelist/lifelist';

export type Residence =
  'resident' | 'breeder' | 'seasonal' | 'winterer' | 'migrant' | 'present' | 'vagrant';

/** A species in one country's checklist (pipeline, GBIF records since 2000). */
export interface CountryEntry {
  status: Residence | null;
  /** Rank-based: 0 = most recorded species in the country, 1 = least. */
  scarcity: number;
}

/**
 * A country's checklist, or null when the reference data has none for it (then rarity is not
 * available for sightings there).
 */
export type CountryChecklist = ReadonlyMap<string, CountryEntry> | null;

export type RarityFactor = 'scarcity' | 'status' | 'iucn';

export interface Rarity {
  /** 0–100. */
  score: number;
  /** The factor that adds the most to the score, for the "why" line. */
  factor: RarityFactor;
  /** Status in the sighting's country; 'vagrant' when the species has no record there. */
  status: Residence;
  scarcity: number;
  iucn: string | null;
}

const WEIGHT: Record<RarityFactor, number> = { scarcity: 0.5, status: 0.3, iucn: 0.2 };
/** 'present' (season unknown) does not count: its weight is shared out, like a missing category. */
const STATUS_POINTS: Record<Exclude<Residence, 'present'>, number> = {
  resident: 0,
  breeder: 15,
  /** Present part of the year, where the season says nothing about breeding. */
  seasonal: 25,
  winterer: 30,
  migrant: 40,
  vagrant: 100,
};
/** DD (data deficient), NE and missing categories do not count: their weight is shared out. */
const IUCN_POINTS: Record<string, number> = {
  LC: 0,
  NT: 25,
  VU: 50,
  EN: 75,
  CR: 100,
  EW: 100,
  EX: 100,
};

export const THREATENED = new Set(['VU', 'EN', 'CR']);

/**
 * Rarity of one species in one country: 50% scarcity in the country, 30% status there, 20% IUCN
 * category (DECISIONS.md, Rarity). A species with no record in the country counts as the
 * scarcest and a vagrant. Null when there is no checklist for the country.
 */
export function rarityIn(
  speciesId: string,
  iucn: string | null,
  country: CountryChecklist,
): Rarity | null {
  if (!country || country.size === 0) return null;
  const entry = country.get(speciesId);
  const scarcity = entry?.scarcity ?? 1;
  // A recorded species with no derived status sits between breeder and winterer.
  const status: Residence = entry ? (entry.status ?? 'breeder') : 'vagrant';
  const parts: [RarityFactor, number][] = [['scarcity', Math.min(1, Math.max(0, scarcity)) * 100]];
  if (status !== 'present') parts.push(['status', STATUS_POINTS[status]]);
  const iucnPoints = iucn ? IUCN_POINTS[iucn] : undefined;
  if (iucnPoints !== undefined) parts.push(['iucn', iucnPoints]);

  const weight = parts.reduce((sum, [f]) => sum + WEIGHT[f], 0);
  const score = Math.round(parts.reduce((sum, [f, p]) => sum + WEIGHT[f] * p, 0) / weight);
  let factor: RarityFactor = 'scarcity';
  let best = -1;
  for (const [f, p] of parts)
    if (WEIGHT[f] * p > best) {
      best = WEIGHT[f] * p;
      factor = f;
    }
  return { score, factor, status, scarcity, iucn };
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
  iucnOf: (speciesId: string) => string | null,
  checklists: ReadonlyMap<string, CountryChecklist>,
): { speciesId: string; rarity: Rarity } | null {
  const speciesId = countableSpecies(s, lookup);
  if (!speciesId || !s.countryId) return null;
  const rarity = rarityIn(speciesId, iucnOf(speciesId), checklists.get(s.countryId) ?? null);
  return rarity ? { speciesId, rarity } : null;
}

/**
 * Species ranked by their rarest sighting, highest first. Ties go to the earlier sighting.
 * Species without any rated sighting are left out.
 */
export function rarestSpecies(
  sightings: CountrySighting[],
  lookup: TaxonLookup,
  iucnOf: (speciesId: string) => string | null,
  checklists: ReadonlyMap<string, CountryChecklist>,
): RareSpecies[] {
  const best = new Map<string, RareSpecies>();
  for (const s of sightings) {
    const r = sightingRarity(s, lookup, iucnOf, checklists);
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
