import { useLiveQuery } from '@/db/useLiveQuery';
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

/**
 * All active observations, their taxa, and the life list (optionally for one year).
 * A bird keeps its all-time number in the list of a year.
 */
export function useLifeList(year: number | null = null) {
  const journal = useJournal();
  const { data: observations } = useLiveQuery(activeObservations(journal));
  const taxa = useTaxa(observations.flatMap((o) => (o.taxonId ? [o.taxonId] : [])));
  const list = useMemo(() => {
    const lookup = (id: string) => taxa.get(id);
    const all = lifeList(observations.map(toSighting), lookup);
    if (year == null) return all;
    const rings = new Map(all.map((e) => [e.speciesId, e.ring]));
    const inYear = observations.filter((o) => o.observedAt.startsWith(String(year)));
    return lifeList(inYear.map(toSighting), lookup).map((e) => ({
      ...e,
      ring: rings.get(e.speciesId) ?? e.ring,
    }));
  }, [observations, taxa, year]);
  const byId = useMemo(() => new Map(observations.map((o) => [o.id, o])), [observations]);
  return { observations, taxa: taxa as Map<string, TaxonSummary>, list, observationById: byId };
}
