import { useTranslation } from 'react-i18next';

import { useReference } from '@/db/DataProvider';
import { getRegion } from '@/db/reference/queries';
import { latestValue, useAsync } from '@/ui/useAsync';

const EMPTY = new Map<string, string>();

/** Names of reference regions in the UI language, keyed by id (missing ids are left out). */
export function useRegionNames(ids: readonly string[]): ReadonlyMap<string, string> {
  const db = useReference();
  const { i18n } = useTranslation();
  const fr = !i18n.language.startsWith('en');
  const key = [...new Set(ids)].sort().join(',');
  const state = useAsync(async () => {
    const regions = await Promise.all((key ? key.split(',') : []).map((id) => getRegion(db, id)));
    return new Map(regions.flatMap((r) => (r ? [[r.id, fr ? r.nameFr : r.nameEn] as const] : [])));
  }, [db, key, fr]);
  return latestValue(state) ?? EMPTY;
}
