import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { useJournal } from '@/db/DataProvider';
import type { TaxonSummary } from '@/db/reference/types';
import { lifeList, type Sighting } from '@/domain/lifelist/lifelist';
import { useTaxa } from '@/features/species/useTaxa';

import { activeObservations, type Observation } from './repo';

export const toSighting = (o: Observation): Sighting => ({
  id: o.id,
  taxonId: o.taxonId,
  observedAt: o.observedAt,
  certainty: o.certainty,
  isEscape: o.isEscape,
  deletedAt: o.deletedAt,
});

/** All active observations, their taxa, and the life list (optionally for one year). */
export function useLifeList(year: number | null = null) {
  const journal = useJournal();
  const { data: observations } = useLiveQuery(activeObservations(journal));
  const taxa = useTaxa(observations.flatMap((o) => (o.taxonId ? [o.taxonId] : [])));
  const list = useMemo(() => {
    const lookup = (id: string) => taxa.get(id);
    const inYear =
      year == null
        ? observations
        : observations.filter((o) => o.observedAt.startsWith(String(year)));
    return lifeList(inYear.map(toSighting), lookup);
  }, [observations, taxa, year]);
  const byId = useMemo(() => new Map(observations.map((o) => [o.id, o])), [observations]);
  return { observations, taxa: taxa as Map<string, TaxonSummary>, list, observationById: byId };
}
