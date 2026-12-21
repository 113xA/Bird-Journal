import { isDated } from '../lifelist/lifelist';
import { THREATENED } from '../rarity/rarity';

/** A countable sighting with what the badges need, already resolved to its species. */
export interface BadgeSighting {
  id: string;
  /** Local ISO 8601 time ("2026-05-01T05:40+02:00"). */
  observedAt: string;
  speciesId: string;
  orderSci: string | null;
  familySci: string | null;
  iucn: string | null;
  continentId: string | null;
  countryId: string | null;
  siteId: string | null;
  /** Rarity score of this sighting, or null when not available. */
  rarity: number | null;
  /** True when the species is a vagrant (or unrecorded) in the sighting's country. */
  vagrant: boolean;
}

export interface BadgeContext {
  /** Species ids of the owls that occur regularly in Europe. Empty: the badge is not offered. */
  europeanOwls: ReadonlySet<string>;
}

export type BadgeGroup =
  'life' | 'year' | 'country' | 'continents' | 'families' | 'habits' | 'rarity' | 'places';

export interface BadgeDef {
  id: string;
  group: BadgeGroup;
  target: number;
}

export interface BadgeStatus extends BadgeDef {
  /** Best value so far, capped at the target. */
  current: number;
  earned: { at: string; observationId: string } | null;
}

const RAPTOR_ORDERS = new Set(['Accipitriformes', 'Falconiformes']);
const WADER_FAMILIES = new Set([
  'Haematopodidae',
  'Recurvirostridae',
  'Ibidorhynchidae',
  'Burhinidae',
  'Chionidae',
  'Pluvianellidae',
  'Pluvianidae',
  'Charadriidae',
  'Rostratulidae',
  'Jacanidae',
  'Pedionomidae',
  'Thinocoridae',
  'Scolopacidae',
  'Dromadidae',
  'Glareolidae',
]);

/** Badge ids are stable: they are stored in badge_award. Labels live in i18n (badges.<id>). */
export function badgeDefs(ctx: BadgeContext): BadgeDef[] {
  const defs: BadgeDef[] = [
    ...[10, 50, 100, 250, 500, 1000].map((n) => ({
      id: `life-${n}`,
      group: 'life' as const,
      target: n,
    })),
    ...[100, 200].map((n) => ({ id: `year-${n}`, group: 'year' as const, target: n })),
    ...[50, 100, 200].map((n) => ({ id: `country-${n}`, group: 'country' as const, target: n })),
    ...[2, 4, 6].map((n) => ({ id: `continents-${n}`, group: 'continents' as const, target: n })),
    { id: 'raptors-10', group: 'families', target: 10 },
    { id: 'woodpeckers-5', group: 'families', target: 5 },
    { id: 'waders-10', group: 'families', target: 10 },
    { id: 'tits-5', group: 'families', target: 5 },
    { id: 'grebes-3', group: 'families', target: 3 },
    { id: 'early-bird', group: 'habits', target: 1 },
    { id: 'every-month', group: 'habits', target: 12 },
    { id: 'day-10', group: 'habits', target: 10 },
    { id: 'day-50', group: 'habits', target: 50 },
    { id: 'first-vagrant', group: 'rarity', target: 1 },
    { id: 'rarity-80', group: 'rarity', target: 1 },
    { id: 'threatened', group: 'rarity', target: 1 },
    { id: 'sites-10', group: 'places', target: 10 },
    { id: 'countries-5', group: 'places', target: 5 },
  ];
  if (ctx.europeanOwls.size > 0)
    defs.splice(
      defs.findIndex((d) => d.id === 'woodpeckers-5'),
      0,
      {
        id: 'european-owls',
        group: 'families',
        target: ctx.europeanOwls.size,
      },
    );
  return defs;
}

/** Running tallies while replaying sightings in time order. */
class Tally {
  private sets = new Map<string, Set<string>>();
  add(key: string, value: string): number {
    let set = this.sets.get(key);
    if (!set) this.sets.set(key, (set = new Set()));
    set.add(value);
    return set.size;
  }
}

/**
 * Replays countable sightings in time order and returns each badge's progress and, once reached,
 * the sighting that earned it.
 */
export function evaluateBadges(sightings: BadgeSighting[], ctx: BadgeContext): BadgeStatus[] {
  const defs = badgeDefs(ctx);
  const status = new Map<string, BadgeStatus>(
    defs.map((d) => [d.id, { ...d, current: 0, earned: null }]),
  );
  const tally = new Tally();
  // Undated sightings are replayed last so that dated badges are earned on their real dates.
  const ordered = [...sightings].sort(
    (a, b) =>
      (isDated(a) ? 0 : 1) - (isDated(b) ? 0 : 1) || a.observedAt.localeCompare(b.observedAt),
  );

  const bump = (id: string, value: number, s: BadgeSighting) => {
    const b = status.get(id);
    if (!b) return;
    b.current = Math.max(b.current, Math.min(value, b.target));
    if (!b.earned && value >= b.target) b.earned = { at: s.observedAt, observationId: s.id };
  };

  for (const s of ordered) {
    const sp = s.speciesId;
    const day = s.observedAt.slice(0, 10);
    const year = s.observedAt.slice(0, 4);
    const life = tally.add('life', sp);
    for (const n of [10, 50, 100, 250, 500, 1000]) bump(`life-${n}`, life, s);
    if (isDated(s)) {
      const inYear = tally.add(`year:${year}`, sp);
      bump('year-100', inYear, s);
      bump('year-200', inYear, s);
    }
    if (s.countryId) {
      const inCountry = tally.add(`country:${s.countryId}`, sp);
      for (const n of [50, 100, 200]) bump(`country-${n}`, inCountry, s);
      bump('countries-5', tally.add('countries', s.countryId), s);
    }
    if (s.continentId) {
      const continents = tally.add('continents', s.continentId);
      for (const n of [2, 4, 6]) bump(`continents-${n}`, continents, s);
    }
    if (s.orderSci && RAPTOR_ORDERS.has(s.orderSci))
      bump('raptors-10', tally.add('raptors', sp), s);
    if (ctx.europeanOwls.has(sp)) bump('european-owls', tally.add('owls', sp), s);
    if (s.familySci === 'Picidae') bump('woodpeckers-5', tally.add('woodpeckers', sp), s);
    if (s.familySci && WADER_FAMILIES.has(s.familySci))
      bump('waders-10', tally.add('waders', sp), s);
    if (s.familySci === 'Paridae') bump('tits-5', tally.add('tits', sp), s);
    if (s.familySci === 'Podicipedidae') bump('grebes-3', tally.add('grebes', sp), s);
    // An imported sighting may have a date and no time.
    const hour = s.observedAt.slice(11, 13);
    if (hour !== '' && Number(hour) < 6) bump('early-bird', 1, s);
    if (isDated(s)) {
      bump('every-month', tally.add(`months:${year}`, s.observedAt.slice(5, 7)), s);
      const inDay = tally.add(`day:${day}`, sp);
      bump('day-10', inDay, s);
      bump('day-50', inDay, s);
    }
    if (s.vagrant) bump('first-vagrant', 1, s);
    if (s.rarity != null && s.rarity >= 80) bump('rarity-80', 1, s);
    if (s.iucn && THREATENED.has(s.iucn)) bump('threatened', 1, s);
    if (s.siteId) bump('sites-10', tally.add('sites', s.siteId), s);
  }
  return defs.map((d) => status.get(d.id) as BadgeStatus);
}
