export type Status = 'resident' | 'breeder' | 'winterer' | 'migrant' | 'vagrant';

/** 12 monthly record counts, January first. */
export type Monthly = number[];

/**
 * Scarcity in [0, 1] from a species' rank among all species recorded in a region:
 * 0 for the most recorded species, 1 for the least recorded. Ties share the best rank.
 */
export function scarcityByRank(counts: Map<string, number>): Map<string, number> {
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const result = new Map<string, number>();
  const last = Math.max(sorted.length - 1, 1);
  let rank = 0;
  sorted.forEach(([key, count], i) => {
    if (i > 0 && count !== sorted[i - 1]![1]) rank = i;
    result.set(key, rank / last);
  });
  return result;
}

/**
 * Monthly presence in [0, 1]: the species' share of all bird records each month (corrects for
 * observer effort), scaled so the best month is 1.
 */
export function relativePresence(species: Monthly, allBirds: Monthly): Monthly {
  const share = species.map((c, m) => (allBirds[m]! > 0 ? c / allBirds[m]! : 0));
  const max = Math.max(...share);
  return share.map((s) => (max > 0 ? Math.round((s / max) * 100) / 100 : 0));
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const PRESENT = 0.25;

/**
 * Status derived from GBIF records (an approximation, labeled as such in the app).
 * Vagrant: fewer records than max(25, 2 per million bird records in the region).
 * Otherwise by season of presence: winter = Dec–Jan, summer = June (avoids passage peaks).
 */
export function deriveStatus(total: number, regionTotal: number, presence: Monthly): Status {
  if (total < Math.max(25, regionTotal * 2e-6)) return 'vagrant';
  const p = (months: number[]) => mean(months.map((m) => presence[m - 1] ?? 0));
  const winter = p([12, 1]);
  const summer = p([6]);
  if (winter >= PRESENT && summer >= PRESENT) return 'resident';
  if (summer >= PRESENT) return 'breeder';
  if (winter >= PRESENT) return 'winterer';
  return 'migrant';
}

export interface FacetResponse {
  count: number;
  facets: { field: string; counts: { name: string; count: number }[] }[];
}

export function facetCounts(res: FacetResponse): Map<string, number> {
  return new Map(res.facets[0]?.counts.map((c) => [c.name, c.count]) ?? []);
}
