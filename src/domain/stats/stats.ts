import {
  countableSpecies,
  isDated,
  type LifeListEntry,
  type Sighting,
  type TaxonLookup,
} from '../lifelist/lifelist';

export interface PlacedSighting extends Sighting {
  countryId: string | null;
}

export interface YearRow {
  year: number;
  /** Species seen that year. */
  species: number;
  /** Species seen for the first time ever that year. */
  lifers: number;
  sightings: number;
}

export interface CountryRow {
  countryId: string;
  species: number;
}

export interface Totals {
  species: number;
  sightings: number;
  countries: number;
  /** Distinct calendar days with at least one countable sighting. */
  days: number;
}

/** The local calendar date of an ISO 8601 timestamp with offset ("2026-05-01T08:12+02:00"). */
const day = (iso: string) => iso.slice(0, 10);
const yearOf = (iso: string) => Number(iso.slice(0, 4));

function countable<T extends Sighting>(sightings: T[], lookup: TaxonLookup) {
  return sightings.flatMap((s) => {
    const sp = countableSpecies(s, lookup);
    return sp ? [{ s, sp }] : [];
  });
}

export function totals(sightings: PlacedSighting[], lookup: TaxonLookup): Totals {
  const rows = countable(sightings, lookup);
  return {
    species: new Set(rows.map((r) => r.sp)).size,
    sightings: rows.length,
    countries: new Set(rows.flatMap((r) => (r.s.countryId ? [r.s.countryId] : []))).size,
    days: new Set(rows.filter((r) => isDated(r.s)).map((r) => day(r.s.observedAt))).size,
  };
}

/** One row per year with sightings, newest first. */
export function byYear(sightings: Sighting[], list: LifeListEntry[], lookup: TaxonLookup) {
  const years = new Map<number, { species: Set<string>; sightings: number; lifers: number }>();
  const row = (y: number) => {
    let r = years.get(y);
    if (!r) years.set(y, (r = { species: new Set(), sightings: 0, lifers: 0 }));
    return r;
  };
  for (const { s, sp } of countable(sightings, lookup)) {
    if (!isDated(s)) continue;
    const r = row(yearOf(s.observedAt));
    r.species.add(sp);
    r.sightings++;
  }
  for (const e of list) if (isDated(e.first)) row(yearOf(e.first.observedAt)).lifers++;
  return [...years]
    .map(([year, r]): YearRow => ({
      year,
      species: r.species.size,
      lifers: r.lifers,
      sightings: r.sightings,
    }))
    .sort((a, b) => b.year - a.year);
}

/** Species seen in each month (1–12) of one year. */
export function byMonth(sightings: Sighting[], year: number, lookup: TaxonLookup): number[] {
  const months = Array.from({ length: 12 }, () => new Set<string>());
  for (const { s, sp } of countable(sightings, lookup)) {
    if (!isDated(s) || yearOf(s.observedAt) !== year) continue;
    months[Number(s.observedAt.slice(5, 7)) - 1]?.add(sp);
  }
  return months.map((m) => m.size);
}

/**
 * Life list size after each month that added a species: the cumulative lifer curve.
 * Undated species have no point but count in the running total, so the first dated point includes them.
 */
export function liferCurve(list: LifeListEntry[]): { month: string; total: number }[] {
  const points: { month: string; total: number }[] = [];
  const sorted = [...list].sort((a, b) => a.ring - b.ring);
  sorted.forEach((e, i) => {
    if (!isDated(e.first)) return;
    const month = e.first.observedAt.slice(0, 7);
    const last = points.at(-1);
    if (last?.month === month) last.total = i + 1;
    else points.push({ month, total: i + 1 });
  });
  return points;
}

/** Distinct species per place, most first (ties by id for a stable order). */
export function speciesPerPlace<T extends Sighting>(
  sightings: T[],
  lookup: TaxonLookup,
  placeOf: (s: T) => string | null | undefined,
): { id: string; species: number }[] {
  const by = new Map<string, Set<string>>();
  for (const { s, sp } of countable(sightings, lookup)) {
    const id = placeOf(s);
    if (!id) continue;
    let set = by.get(id);
    if (!set) by.set(id, (set = new Set()));
    set.add(sp);
  }
  return [...by]
    .map(([id, set]) => ({ id, species: set.size }))
    .sort((a, b) => b.species - a.species || a.id.localeCompare(b.id));
}

/** Countries by species seen, most first. */
export function topCountries(
  sightings: PlacedSighting[],
  lookup: TaxonLookup,
  limit = 10,
): CountryRow[] {
  return speciesPerPlace(sightings, lookup, (s) => s.countryId)
    .slice(0, limit)
    .map(({ id, species }) => ({ countryId: id, species }));
}
