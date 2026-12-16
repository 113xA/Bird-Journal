import { useMemo } from 'react';

import { useReference } from '@/db/DataProvider';
import { checklist } from '@/db/reference/queries';
import { type CountryChecklist, rarestSpecies, sightingRarity } from '@/domain/rarity/rarity';
import { usePlacedSightings } from '@/features/places/usePlacedSightings';
import { latestValue, useAsync } from '@/ui/useAsync';

const NO_CHECKLISTS: ReadonlyMap<string, CountryChecklist> = new Map();

/** Country checklists for every country with a sighting, and rarity derived from them. */
export function useRarity() {
  const db = useReference();
  const { sightings, lookup, observations } = usePlacedSightings();
  const countries = useMemo(
    () =>
      [...new Set(sightings.flatMap((s) => (s.countryId ? [s.countryId] : [])))].sort().join(','),
    [sightings],
  );
  const state = useAsync(async () => {
    const out = new Map<string, CountryChecklist>();
    for (const id of countries ? countries.split(',') : []) {
      const rows = await checklist(db, id);
      out.set(id, rows.length ? new Map(rows.map((r) => [r.taxonId, r])) : null);
    }
    return out;
  }, [db, countries]);
  const checklists = latestValue(state) ?? NO_CHECKLISTS;
  const iucnOf = useMemo(() => (id: string) => lookup(id)?.iucn ?? null, [lookup]);
  const rare = useMemo(
    () => rarestSpecies(sightings, lookup, iucnOf, checklists),
    [sightings, lookup, iucnOf, checklists],
  );
  const bySighting = useMemo(() => {
    const out = new Map<string, ReturnType<typeof sightingRarity>>();
    for (const s of sightings) out.set(s.id, sightingRarity(s, lookup, iucnOf, checklists));
    return out;
  }, [sightings, lookup, iucnOf, checklists]);
  return {
    rare,
    bySighting,
    sightings,
    observations,
    lookup,
    loading: state.status === 'loading' && checklists === NO_CHECKLISTS,
  };
}
