import type { BadgeStatus } from '../badges/badges';
import type { PlacedSighting } from '../catalog/progress';
import { countableSpecies, isDated, lifeList, type TaxonLookup } from '../lifelist/lifelist';
import type { Rarity } from '../rarity/rarity';

export interface WrappedRarest {
  speciesId: string;
  rarity: Rarity;
  countryId: string | null;
  at: string;
}

/** One year in review. Every field comes from the journal; nothing is estimated. */
export interface Wrapped {
  year: number;
  species: number;
  sightings: number;
  days: number;
  /** Species seen for the first time ever this year, in order. */
  lifers: { speciesId: string; at: string }[];
  /** The year's first sighting. */
  firstBird: { speciesId: string; at: string };
  rarest: WrappedRarest | null;
  /** Species per calendar month, January first. */
  months: number[];
  /** Index (0–11) of the month with most species; earliest wins ties. Null without sightings. */
  bestMonth: number | null;
  bestDay: { date: string; species: number } | null;
  /** Family with the most species this year (with one of them), when it has at least two. */
  topFamily: { familySci: string; species: number; speciesId: string } | null;
  /** Species with the most sightings this year, when seen more than once. */
  mostSeen: { speciesId: string; count: number } | null;
  countries: number;
  topCountry: { countryId: string; species: number } | null;
  /** Badges first earned this year, in order. */
  badges: { id: string; target: number; at: string }[];
}

export type FamilyOf = (speciesId: string) => string | null;
export type RarityOf = (sightingId: string) => { speciesId: string; rarity: Rarity } | null;

const yearOf = (iso: string) => Number(iso.slice(0, 4));

/** Years with at least one dated countable sighting, latest first. Undated sightings belong to no year. */
export function wrappedYears(sightings: PlacedSighting[], lookup: TaxonLookup): number[] {
  const years = new Set<number>();
  for (const s of sightings)
    if (isDated(s) && countableSpecies(s, lookup)) years.add(yearOf(s.observedAt));
  return [...years].sort((a, b) => b - a);
}

/** Most entries per key; the first key to reach the maximum wins ties. */
function top<K>(counts: Map<K, number>): [K, number] | null {
  let best: [K, number] | null = null;
  for (const e of counts) if (!best || e[1] > best[1]) best = e;
  return best;
}

export function buildWrapped(
  year: number,
  sightings: PlacedSighting[],
  lookup: TaxonLookup,
  rarityOf: RarityOf,
  badges: BadgeStatus[],
  familyOf: FamilyOf,
): Wrapped | null {
  const rows = sightings
    .filter((s) => isDated(s) && yearOf(s.observedAt) === year)
    .flatMap((s) => {
      const sp = countableSpecies(s, lookup);
      return sp ? [{ s, sp }] : [];
    })
    .sort((a, b) => a.s.observedAt.localeCompare(b.s.observedAt) || a.s.id.localeCompare(b.s.id));
  const first = rows[0];
  if (!first) return null;

  const species = new Set<string>();
  const days = new Map<string, Set<string>>();
  const months = Array.from({ length: 12 }, () => new Set<string>());
  const perSpecies = new Map<string, number>();
  const perCountry = new Map<string, Set<string>>();
  let rarest: WrappedRarest | null = null;

  for (const { s, sp } of rows) {
    species.add(sp);
    const date = s.observedAt.slice(0, 10);
    days.set(date, (days.get(date) ?? new Set()).add(sp));
    months[Number(s.observedAt.slice(5, 7)) - 1]?.add(sp);
    perSpecies.set(sp, (perSpecies.get(sp) ?? 0) + 1);
    if (s.countryId)
      perCountry.set(s.countryId, (perCountry.get(s.countryId) ?? new Set()).add(sp));
    const r = rarityOf(s.id);
    if (r && (!rarest || r.rarity.score > rarest.rarity.score))
      rarest = {
        speciesId: r.speciesId,
        rarity: r.rarity,
        countryId: s.countryId,
        at: s.observedAt,
      };
  }

  // An undated first sighting is never a lifer of a year: the species is not new in any dated year.
  const lifers = lifeList(sightings, lookup)
    .filter((e) => isDated(e.first) && yearOf(e.first.observedAt) === year)
    .map((e) => ({ speciesId: e.speciesId, at: e.first.observedAt }));

  const monthCounts = months.map((m) => m.size);
  const bestMonthCount = Math.max(...monthCounts);
  const day = top(new Map([...days].map(([d, set]) => [d, set.size])));
  const seen = top(perSpecies);
  const perFamily = new Map<string, string[]>();
  for (const sp of species) {
    const f = familyOf(sp);
    if (f) perFamily.set(f, [...(perFamily.get(f) ?? []), sp]);
  }
  const family = top(new Map([...perFamily].map(([f, list]) => [f, list.length])));
  const example = family && perFamily.get(family[0])?.[0];
  const country = top(new Map([...perCountry].map(([c, set]) => [c, set.size])));

  return {
    year,
    species: species.size,
    sightings: rows.length,
    days: days.size,
    lifers,
    firstBird: { speciesId: first.sp, at: first.s.observedAt },
    rarest,
    months: monthCounts,
    bestMonth: bestMonthCount > 0 ? monthCounts.indexOf(bestMonthCount) : null,
    bestDay: day ? { date: day[0], species: day[1] } : null,
    topFamily:
      family && example && family[1] > 1
        ? { familySci: family[0], species: family[1], speciesId: example }
        : null,
    mostSeen: seen && seen[1] > 1 ? { speciesId: seen[0], count: seen[1] } : null,
    countries: perCountry.size,
    topCountry: country ? { countryId: country[0], species: country[1] } : null,
    badges: badges
      .filter((b) => b.earned && yearOf(b.earned.at) === year)
      .sort((a, b) => (a.earned?.at ?? '').localeCompare(b.earned?.at ?? ''))
      .map((b) => ({ id: b.id, target: b.target, at: b.earned?.at ?? '' })),
  };
}
