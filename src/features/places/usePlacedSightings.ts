import { useMemo } from 'react';

import type { PlacedSighting } from '@/domain/catalog/progress';
import { toSighting, useLifeList } from '@/features/journal/useLifeList';

/** Active observations with their stored region ids, plus a taxon lookup for roll-up. */
export function usePlacedSightings() {
  const { observations, taxa, list } = useLifeList();
  const sightings = useMemo<PlacedSighting[]>(
    () =>
      observations.map((o) => ({
        ...toSighting(o),
        continentId: o.continentId,
        countryId: o.countryId,
        admin1Id: o.admin1Id,
        admin2Id: o.admin2Id,
      })),
    [observations],
  );
  const lookup = useMemo(() => (id: string) => taxa.get(id), [taxa]);
  return { sightings, lookup, observations, list };
}
