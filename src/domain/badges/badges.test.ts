import { type BadgeSighting, badgeDefs, evaluateBadges } from './badges';

let n = 0;
function s(over: Partial<BadgeSighting>): BadgeSighting {
  n += 1;
  return {
    id: `o${n}`,
    observedAt: '2026-05-01T08:00+02:00',
    speciesId: `sp${n}`,
    orderSci: null,
    familySci: null,
    iucn: 'LC',
    continentId: 'EU',
    countryId: 'BE',
    siteId: null,
    rarity: 10,
    vagrant: false,
    ...over,
  };
}
const ctx = { europeanOwls: new Set(['owl1', 'owl2']) };
const byId = (list: ReturnType<typeof evaluateBadges>) => new Map(list.map((b) => [b.id, b]));

describe('evaluateBadges', () => {
  it('offers about 25 badges with unique ids', () => {
    const ids = badgeDefs(ctx).map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(25);
    expect(badgeDefs({ europeanOwls: new Set() }).some((d) => d.id === 'european-owls')).toBe(
      false,
    );
  });

  it('earns life-10 on the 10th species, not on repeats, and dates it', () => {
    const list = [
      ...Array.from({ length: 9 }, (_, i) => s({ observedAt: `2026-01-0${i + 1}T08:00` })),
      s({ speciesId: 'sp1', observedAt: '2026-02-01T08:00' }),
      s({ observedAt: '2026-03-01T08:00' }),
    ];
    const life = byId(evaluateBadges(list, ctx)).get('life-10');
    expect(life?.earned).toEqual({ at: '2026-03-01T08:00', observationId: list[10]?.id });
    expect(life?.current).toBe(10);
    expect(byId(evaluateBadges(list.slice(0, 5), ctx)).get('life-10')?.current).toBe(5);
  });

  it('replays in time order whatever the input order', () => {
    const late = s({ observedAt: '2027-01-01T08:00', countryId: 'FR' });
    const early = s({ observedAt: '2026-01-01T08:00', countryId: 'BE' });
    const list = [
      late,
      early,
      ...['NL', 'DE', 'ES'].map((c, i) =>
        s({ countryId: c, observedAt: `2026-0${i + 2}-01T08:00` }),
      ),
    ];
    expect(byId(evaluateBadges(list, ctx)).get('countries-5')?.earned?.observationId).toBe(late.id);
  });

  it('handles families, owls, habits and rarity', () => {
    const list = [
      s({ speciesId: 'owl1' }),
      s({ speciesId: 'owl2' }),
      s({ familySci: 'Podicipedidae' }),
      s({ familySci: 'Podicipedidae' }),
      s({ familySci: 'Podicipedidae' }),
      s({ observedAt: '2026-06-01T05:40+02:00' }),
      s({ vagrant: true, rarity: 85 }),
      s({ iucn: 'EN' }),
    ];
    const b = byId(evaluateBadges(list, ctx));
    for (const id of [
      'european-owls',
      'grebes-3',
      'early-bird',
      'first-vagrant',
      'rarity-80',
      'threatened',
    ])
      expect(b.get(id)?.earned).not.toBeNull();
    expect(b.get('tits-5')?.earned).toBeNull();
  });

  it('counts months within one year for every-month', () => {
    const list = Array.from({ length: 12 }, (_, i) =>
      s({ speciesId: 'robin', observedAt: `2026-${String(i + 1).padStart(2, '0')}-15T08:00` }),
    );
    expect(byId(evaluateBadges(list, ctx)).get('every-month')?.earned?.at).toBe('2026-12-15T08:00');
    const split = [
      ...list.slice(0, 6),
      ...list.slice(6).map((x) => ({ ...x, observedAt: `2027${x.observedAt.slice(4)}` })),
    ];
    expect(byId(evaluateBadges(split, ctx)).get('every-month')?.current).toBe(6);
  });
});

describe('undated sightings', () => {
  const sp = (i: number) => `sp${i}`;
  const undated = (i: number): BadgeSighting => ({
    id: `u${i}`,
    observedAt: '',
    speciesId: sp(i),
    orderSci: null,
    familySci: null,
    iucn: null,
    continentId: null,
    countryId: null,
    siteId: null,
    rarity: null,
    vagrant: false,
  });

  test('undated sightings count for all-time badges only', () => {
    const list = Array.from({ length: 10 }, (_, i) => undated(i));
    const b = byId(evaluateBadges(list, ctx));
    expect(b.get('life-10')?.current).toBe(10);
    expect(b.get('life-10')?.earned?.observationId).toBe('u9');
    expect(b.get('year-100')?.current).toBe(0);
    expect(b.get('every-month')?.current).toBe(0);
    expect(b.get('day-10')?.current).toBe(0);
    expect(b.get('day-10')?.earned).toBeNull();
  });
});
