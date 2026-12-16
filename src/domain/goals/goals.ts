import type { PlacedSighting } from '../catalog/progress';
import { countableSpecies, type TaxonLookup } from '../lifelist/lifelist';

export interface Goal {
  id: string;
  target: number;
  /** Calendar year, or null for all time. */
  year: number | null;
  /** Continent, country, admin1 or admin2 id, or null for everywhere. */
  regionId: string | null;
}

export interface GoalProgress {
  goal: Goal;
  species: number;
  /** 0–1. */
  fraction: number;
  done: boolean;
}

const inRegion = (s: PlacedSighting, regionId: string) =>
  s.continentId === regionId ||
  s.countryId === regionId ||
  s.admin1Id === regionId ||
  s.admin2Id === regionId;

/** Countable species seen within the goal's year and region. */
export function goalProgress(
  goal: Goal,
  sightings: PlacedSighting[],
  lookup: TaxonLookup,
): GoalProgress {
  const seen = new Set<string>();
  for (const s of sightings) {
    if (goal.year != null && Number(s.observedAt.slice(0, 4)) !== goal.year) continue;
    if (goal.regionId && !inRegion(s, goal.regionId)) continue;
    const sp = countableSpecies(s, lookup);
    if (sp) seen.add(sp);
  }
  const target = Math.max(1, goal.target);
  return {
    goal,
    species: seen.size,
    fraction: Math.min(1, seen.size / target),
    done: seen.size >= target,
  };
}

/** Accepts whole numbers from 1 to 20,000 (more than every bird species). */
export function parseTarget(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= 20000 ? n : null;
}
