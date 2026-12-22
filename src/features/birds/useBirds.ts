import { useLiveQuery } from '@/db/useLiveQuery';
import { eq } from 'drizzle-orm';
import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { useJournal, useReference } from '@/db/DataProvider';
import { setting } from '@/db/journal/schema';
import { birdList, type ListScope, listCountries, neighborsOf } from '@/db/reference/birdList';
import { locate } from '@/db/reference/locate';
import { getRegion } from '@/db/reference/queries';
import type { ListedBird } from '@/domain/catalog/birdList';
import { countableSpecies } from '@/domain/lifelist/lifelist';
import { fixOf, useCurrentLocation } from '@/features/observe/useLocation';
import { useRarity } from '@/features/rarity/useRarity';
import type { Lang } from '@/i18n';
import { latestValue, useAsync } from '@/ui/useAsync';

/** The lists to choose from: around where you are, or any other country by its id. */
export type ListChoice = 'here' | 'neighbors' | 'continent' | 'world' | (string & {});

/** Setting: the country the lists were last opened in. */
export const COUNTRY_KEY = 'birds.country';
const FIRST_COUNTRY = 'BE';

/** The country you are in: found from the position, else the last one found, else Belgium. */
function useCountry() {
  const ref = useReference();
  const journal = useJournal();
  const location = useCurrentLocation();
  const fix = fixOf(location);
  // Rounded so small GPS jitter does not run the lookup again.
  const key = fix ? `${fix.lat.toFixed(2)},${fix.lon.toFixed(2)}` : null;
  const found = latestValue(
    useAsync(
      async () => (fix ? (await locate(ref, fix.lat, fix.lon)).countryId : null),
      [ref, key],
    ),
  );
  const { data: stored, updatedAt } = useLiveQuery(
    journal.select().from(setting).where(eq(setting.key, COUNTRY_KEY)),
  );
  const last = stored[0]?.value;
  useEffect(() => {
    if (!found || updatedAt === undefined || found === last) return;
    void journal
      .insert(setting)
      .values({ key: COUNTRY_KEY, value: found })
      .onConflictDoUpdate({ target: setting.key, set: { value: found } });
  }, [journal, found, last, updatedAt]);
  return {
    fix,
    countryId: found ?? last ?? FIRST_COUNTRY,
    /** Null when no position was ever found. */
    hereId: found ?? last ?? null,
    /** False while the last list is still being read. */
    known: updatedAt !== undefined,
  };
}

/** The bird list of a place, what was seen of it, and how rare each bird is. */
export function useBirds(choice: ListChoice) {
  const ref = useReference();
  const { i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const { fix, countryId, hereId, known } = useCountry();

  const around = latestValue(
    useAsync(async () => {
      if (!known) return undefined;
      const [country, neighbors, countries] = await Promise.all([
        getRegion(ref, countryId),
        neighborsOf(ref, countryId),
        listCountries(ref),
      ]);
      const continent = country?.parentId ? await getRegion(ref, country.parentId) : null;
      return { country, neighbors, countries, continent };
    }, [ref, countryId, known]),
  );

  const scope = useMemo<ListScope | null>(() => {
    if (!around) return null;
    if (choice === 'world') return { world: true };
    if (choice === 'here') return { world: false, regionIds: [countryId] };
    if (choice === 'neighbors')
      return { world: false, regionIds: [countryId, ...around.neighbors] };
    if (choice === 'continent')
      return around.continent
        ? { world: false, regionIds: [around.continent.id] }
        : { world: true };
    return { world: false, regionIds: [choice] };
  }, [around, choice, countryId]);
  const birds = latestValue(
    useAsync(async () => (scope ? birdList(ref, scope) : undefined), [ref, scope]),
  );

  const { sightings, lookup, rare } = useRarity();
  /** Species seen, each with its sightings. */
  const seen = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const s of sightings) {
      const id = countableSpecies(s, lookup);
      if (id) out.set(id, [...(out.get(id) ?? []), s.id]);
    }
    return out;
  }, [sightings, lookup]);
  const seenIds = useMemo<ReadonlySet<string>>(() => new Set(seen.keys()), [seen]);
  const scoreOf = useMemo(() => {
    const where = new Map(rare.map((r) => [r.speciesId, r.rarity.score]));
    return (b: ListedBird) => where.get(b.id) ?? b.rarity;
  }, [rare]);

  const countryNames = useMemo(
    () =>
      new Map(
        (around?.countries ?? []).map((c) => [c.id, lang === 'fr' ? c.nameFr : c.nameEn] as const),
      ),
    [around, lang],
  );
  const { continent, neighbors } = around ?? {};
  const listName = useCallback(
    (c: ListChoice) => {
      if (c === 'here') return countryNames.get(countryId);
      if (c === 'continent') return lang === 'fr' ? continent?.nameFr : continent?.nameEn;
      return countryNames.get(c);
    },
    [countryNames, countryId, continent, lang],
  );

  return {
    ref,
    lang,
    fix,
    countryId,
    hereId,
    /** An island touches no country. */
    hasNeighbors: (neighbors?.length ?? 0) > 0,
    birds: birds ?? null,
    seen,
    seenIds,
    scoreOf,
    countryNames,
    listName,
  };
}

/** Keeps a message on screen for a few seconds. */
export function useNotice<T>(ms = 6000): [T | null, Dispatch<SetStateAction<T | null>>] {
  const [notice, setNotice] = useState<T | null>(null);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), ms);
    return () => clearTimeout(id);
  }, [notice, ms]);
  return [notice, setNotice];
}
