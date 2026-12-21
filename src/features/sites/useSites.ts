import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { useJournal } from '@/db/DataProvider';
import { speciesPerPlace } from '@/domain/stats/stats';
import { activeSites, type Observation } from '@/features/journal/repo';
import { useLifeList } from '@/features/journal/useLifeList';

/** The user's sites with at least one species, most species first; optionally for one filter. */
export function useSites(keep?: (o: Observation) => boolean) {
  const journal = useJournal();
  const { observations, taxa } = useLifeList();
  const { data: sites } = useLiveQuery(activeSites(journal));
  return useMemo(() => {
    const byId = new Map(sites.map((s) => [s.id, s]));
    return speciesPerPlace(
      keep ? observations.filter(keep) : observations,
      (id) => taxa.get(id),
      (o) => o.siteId,
    ).flatMap(({ id, species }) => {
      const site = byId.get(id);
      return site ? [{ site, species }] : [];
    });
  }, [observations, taxa, sites, keep]);
}
