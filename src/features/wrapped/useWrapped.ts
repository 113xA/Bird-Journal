import { useMemo } from 'react';

import { buildWrapped, wrappedYears } from '@/domain/wrapped/wrapped';
import { useBadges } from '@/features/badges/useBadges';

/** The year in review, built from the journal, rarity and badges. Null: nothing that year. */
export function useWrapped(year: number) {
  const { badges, sightings, lookup, bySighting } = useBadges();
  const wrapped = useMemo(
    () =>
      buildWrapped(
        year,
        sightings,
        lookup,
        (id) => bySighting.get(id) ?? null,
        badges,
        (id) => lookup(id)?.familySci ?? null,
      ),
    [year, sightings, lookup, bySighting, badges],
  );
  const years = useMemo(() => wrappedYears(sightings, lookup), [sightings, lookup]);
  return { wrapped, years, lookup };
}
