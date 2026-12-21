/** Bird records of one country: all of them, and per species. */
export interface CountryRecords {
  all: number;
  species: ReadonlyMap<string, number>;
}

/** Fewer records than this can be a single lost bird. */
const MIN_RECORDS = 5;
/**
 * How far below its best country a species' share of the bird records may be to still be at home.
 * Countries with few records give extreme shares (one trip to one marsh), so they are allowed a
 * wider margin. Checked on birds whose home is known: see DECISIONS.md, Rarity.
 */
const MARGINS = [
  { countryRecords: 1_000_000, share: 1 / 100 },
  { countryRecords: 10_000, share: 1 / 1000 },
];

/**
 * The countries where each species is at home: it makes up a normal share of the bird records
 * there, compared with the country where that share is highest. A plain count would not do: one
 * lost bird can attract hundreds of records.
 */
export function homeCountries(
  countries: ReadonlyMap<string, CountryRecords>,
): Map<string, Set<string>> {
  const shares = new Map<string, { id: string; share: number; count: number; all: number }[]>();
  for (const [id, { all, species }] of countries) {
    for (const [taxon, count] of species) {
      const list = shares.get(taxon) ?? [];
      list.push({ id, share: count / all, count, all });
      shares.set(taxon, list);
    }
  }
  const homes = new Map<string, Set<string>>();
  for (const [taxon, list] of shares) {
    // Species recorded only a handful of times anywhere: every record counts.
    const enough = list.filter((s) => s.count >= MIN_RECORDS);
    const pool = enough.length > 0 ? enough : list;
    const lowest = Math.max(
      0,
      ...MARGINS.map(
        (m) =>
          m.share *
          Math.max(0, ...pool.filter((s) => s.all >= m.countryRecords).map((s) => s.share)),
      ),
    );
    homes.set(taxon, new Set(pool.filter((s) => s.share >= lowest).map((s) => s.id)));
  }
  return homes;
}

type Vec = [number, number, number];

const EARTH_KM = 6371;
/** Points are kept on this grid, in degrees: close enough for distances between countries. */
const GRID = 0.2;

/** The outline of a shape as evenly spread points on the unit sphere. */
export function outline(rings: number[][][]): Vec[] {
  const cells = new Map<string, Vec>();
  const add = (lon: number, lat: number) => {
    const key = `${Math.round(lon / GRID)},${Math.round(lat / GRID)}`;
    if (cells.has(key)) return;
    const [a, b] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
    cells.set(key, [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)]);
  };
  for (const ring of rings) {
    ring.forEach(([lon, lat], i) => {
      const [pLon, pLat] = ring[Math.max(0, i - 1)]!;
      const steps = Math.max(
        1,
        Math.ceil(Math.max(Math.abs(lon! - pLon!), Math.abs(lat! - pLat!)) / GRID),
      );
      for (let s = 1; s <= steps; s++)
        add(pLon! + ((lon! - pLon!) * s) / steps, pLat! + ((lat! - pLat!) * s) / steps);
    });
  }
  return [...cells.values()];
}

/** Shortest distance between two outlines. Zero for neighbors: within the grid's own error. */
export function distanceKm(a: Vec[], b: Vec[]): number {
  let best = -1;
  for (const p of a)
    for (const q of b) {
      const dot = p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      if (dot > best) best = dot;
    }
  const km = EARTH_KM * Math.acos(Math.min(1, best));
  return km < 25 ? 0 : Math.round(km);
}
