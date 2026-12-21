export type Status =
  'resident' | 'breeder' | 'seasonal' | 'winterer' | 'migrant' | 'present' | 'vagrant';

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
/** Below this many records, the monthly pattern is mostly noise. */
const MIN_FOR_SEASON = 40;

/**
 * Status derived from GBIF records (an approximation, labeled as such in the app).
 * Vagrant: fewer records than 25, or than 2 per million bird records in the region. Where few
 * people report birds (under 500,000 records), the 25 shrinks in proportion, down to 2.
 * Present: recorded too rarely to tell the season.
 * Otherwise by season of presence: winter = Dec–Jan, summer = June (avoids passage peaks).
 * That reading only holds in the north (`boreal`): in the tropics and the south, December is also
 * when boreal migrants visit, so a bird absent in one season is only called seasonal.
 */
export function deriveStatus(
  total: number,
  regionTotal: number,
  presence: Monthly,
  boreal = true,
): Status {
  const few = Math.min(25, Math.max(2, regionTotal / 20_000));
  if (total < Math.max(few, regionTotal * 2e-6)) return 'vagrant';
  if (total < MIN_FOR_SEASON) return 'present';
  const p = (months: number[]) => mean(months.map((m) => presence[m - 1] ?? 0));
  const winter = p([12, 1]);
  const summer = p([6]);
  if (winter >= PRESENT && summer >= PRESENT) return 'resident';
  if (!boreal) return 'seasonal';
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

export interface NameIndex {
  species: Map<string, string>;
  byEpithetFamily: Map<string, string[]>;
  /** "Corvus cornix" -> "corvus_corone" when cornix is a subspecies of Corvus corone. */
  subspecies: Map<string, string[]>;
}

const parts = (sci: string) => sci.split(' ');

export function buildNameIndex(
  taxa: { id: string; sci: string; rank: string; parentId: string | null; familySci: string }[],
): NameIndex {
  const idx: NameIndex = { species: new Map(), byEpithetFamily: new Map(), subspecies: new Map() };
  const push = (m: Map<string, string[]>, k: string, v: string) =>
    m.set(k, [...(m.get(k) ?? []), v]);
  for (const t of taxa) {
    const [genus, sp, ssp] = parts(t.sci);
    if (t.rank === 'species') {
      idx.species.set(t.sci, t.id);
      push(idx.byEpithetFamily, `${sp} ${t.familySci}`, t.id);
    } else if (t.parentId && ssp) {
      push(idx.subspecies, `${genus} ${ssp}`, t.parentId);
    }
  }
  return idx;
}

/**
 * Maps a GBIF species name to a taxon when Wikidata gave no GBIF key: exact name, then a lump
 * (GBIF species = one of our subspecies, same genus), then a genus move (same epithet and family).
 * Ambiguous matches return null.
 */
export function matchGbifName(name: string, family: string | null, idx: NameIndex): string | null {
  const exact = idx.species.get(name);
  if (exact) return exact;
  const lump = [...new Set(idx.subspecies.get(name) ?? [])];
  if (lump.length === 1) return lump[0]!;
  const [, sp] = parts(name);
  const moved = family ? idx.byEpithetFamily.get(`${sp} ${family}`) : undefined;
  return moved?.length === 1 ? moved[0]! : null;
}

/** Sums per-key counts into per-taxon counts (lumps and duplicate GBIF keys). */
export function sumByTaxon<T extends number | Monthly>(
  byKey: Map<string, T>,
  keyToTaxon: Map<string, string>,
  add: (a: T, b: T) => T,
): Map<string, T> {
  const out = new Map<string, T>();
  for (const [key, v] of byKey) {
    const id = keyToTaxon.get(key);
    if (!id) continue;
    const prev = out.get(id);
    out.set(id, prev === undefined ? v : add(prev, v));
  }
  return out;
}
