import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useEffect, useMemo, useRef } from 'react';

import { useJournal, useReference } from '@/db/DataProvider';
import { badgeAward } from '@/db/journal/schema';
import { checklist, getTaxa } from '@/db/reference/queries';
import { type BadgeSighting, type BadgeStatus, evaluateBadges } from '@/domain/badges/badges';
import { countableSpecies } from '@/domain/lifelist/lifelist';
import { useRarity } from '@/features/rarity/useRarity';
import { latestValue, useAsync } from '@/ui/useAsync';

const EUROPE = 'C-EU';
const NONE: ReadonlySet<string> = new Set();

/**
 * Badge progress from the journal. `fresh`: earned badges not yet in badge_award (not seen yet).
 * Reading this marks nothing as seen: the Badges view does that with useMarkBadgesSeen.
 */
export function useBadges() {
  const db = useReference();
  const journal = useJournal();
  const { sightings, lookup, observations, bySighting } = useRarity();
  const owls = latestValue(
    useAsync(async () => {
      const europe = (await checklist(db, EUROPE)).filter((r) => r.status !== 'vagrant');
      const taxa = await getTaxa(
        db,
        europe.map((r) => r.taxonId),
      );
      return new Set(
        [...taxa.values()].filter((t) => t.orderSci === 'Strigiformes').map((t) => t.id),
      );
    }, [db]),
  );

  const siteOf = useMemo(() => new Map(observations.map((o) => [o.id, o.siteId])), [observations]);
  const input = useMemo<BadgeSighting[]>(
    () =>
      sightings.flatMap((s) => {
        const speciesId = countableSpecies(s, lookup);
        const taxon = speciesId ? lookup(speciesId) : undefined;
        if (!speciesId) return [];
        const r = bySighting.get(s.id)?.rarity ?? null;
        return [
          {
            id: s.id,
            observedAt: s.observedAt,
            speciesId,
            orderSci: taxon?.orderSci ?? null,
            familySci: taxon?.familySci ?? null,
            iucn: taxon?.iucn ?? null,
            continentId: s.continentId,
            countryId: s.countryId,
            siteId: siteOf.get(s.id) ?? null,
            rarity: r?.score ?? null,
            vagrant: r?.status === 'vagrant',
          },
        ];
      }),
    [sightings, lookup, bySighting, siteOf],
  );
  const badges = useMemo(
    () =>
      owls
        ? evaluateBadges(input, { europeanOwls: owls })
        : evaluateBadges(input, { europeanOwls: NONE }),
    [input, owls],
  );

  const { data: awards, updatedAt } = useLiveQuery(journal.select().from(badgeAward));
  const loaded = updatedAt !== undefined && owls !== undefined;
  const fresh = useMemo(() => {
    if (!loaded) return NONE;
    const stored = new Set(awards.map((a) => a.badgeId));
    return new Set(badges.filter((b) => b.earned && !stored.has(b.id)).map((b) => b.id));
  }, [loaded, awards, badges]);

  return { badges, fresh, sightings, lookup, bySighting };
}

/** Stores the fresh badges in badge_award when the calling screen closes: they are new once. */
export function useMarkBadgesSeen(badges: BadgeStatus[], fresh: ReadonlySet<string>) {
  const journal = useJournal();
  const pending = useRef<(typeof badgeAward.$inferInsert)[]>([]);
  useEffect(() => {
    pending.current = badges.flatMap((b) =>
      b.earned && fresh.has(b.id)
        ? [{ badgeId: b.id, awardedAt: b.earned.at, observationId: b.earned.observationId }]
        : [],
    );
  }, [badges, fresh]);
  useEffect(
    () => () => {
      if (pending.current.length)
        void journal.insert(badgeAward).values(pending.current).onConflictDoNothing();
    },
    [journal],
  );
}
