import { useMemo } from 'react';

import { useReference } from '@/db/DataProvider';
import { checklist, strays } from '@/db/reference/queries';
import { type CountryChecklist, rarestSpecies, sightingRarity } from '@/domain/rarity/rarity';
import { countableSpecies } from '@/domain/lifelist/lifelist';
import { usePlacedSightings } from '@/features/places/usePlacedSightings';
import { latestValue, useAsync } from '@/ui/useAsync';

const NO_CHECKLISTS: ReadonlyMap<string, CountryChecklist> = new Map();

/** Country checklists for every country with a sighting, and rarity derived from them. */
export function useRarity() {
  const db = useReference();
  const { sightings, lookup, observations } = usePlacedSightings();
  /** "BE:species,species;FR:…": what was seen where, as a value the query can depend on. */
  const seenIn = useMemo(() => {
    const byCountry = new Map<string, Set<string>>();
    for (const s of sightings) {
      const speciesId = countableSpecies(s, lookup);
      if (!speciesId || !s.countryId) continue;
      byCountry.set(s.countryId, (byCountry.get(s.countryId) ?? new Set()).add(speciesId));
    }
    return JSON.stringify([...byCountry].map(([id, seen]) => [id, [...seen].sort()]).sort());
  }, [sightings, lookup]);
  const state = useAsync(async () => {
    const out = new Map<string, CountryChecklist>();
    for (const [id, seen] of JSON.parse(seenIn) as [string, string[]][]) {
      const rows = await checklist(db, id);
      const entries = new Map(rows.map((r) => [r.taxonId, r]));
      const firsts = seen.filter((s) => !entries.has(s));
      if (rows.length) for (const r of await strays(db, id, firsts)) entries.set(r.taxonId, r);
      out.set(id, rows.length ? entries : null);
    }
    return out;
  }, [db, seenIn]);
  const checklists = latestValue(state) ?? NO_CHECKLISTS;
  const rare = useMemo(
    () => rarestSpecies(sightings, lookup, checklists),
    [sightings, lookup, checklists],
  );
  const bySighting = useMemo(() => {
    const out = new Map<string, ReturnType<typeof sightingRarity>>();
    for (const s of sightings) out.set(s.id, sightingRarity(s, lookup, checklists));
    return out;
  }, [sightings, lookup, checklists]);
  return {
    rare,
    bySighting,
    sightings,
    observations,
    lookup,
    loading: state.status === 'loading' && checklists === NO_CHECKLISTS,
  };
}
