import { useReference } from '@/db/DataProvider';
import { getTaxa } from '@/db/reference/queries';
import type { TaxonSummary } from '@/db/reference/types';
import { latestValue, useAsync } from '@/ui/useAsync';

const EMPTY = new Map<string, TaxonSummary>();

/** Taxa for a set of ids, plus the parents of any subspecies (for roll-up). */
export function useTaxa(ids: string[]): Map<string, TaxonSummary> {
  const db = useReference();
  const key = [...new Set(ids)].sort().join(',');
  const state = useAsync(async () => {
    const taxa = await getTaxa(db, key ? key.split(',') : []);
    const parents = [...taxa.values()].flatMap((t) =>
      t.parentId && !taxa.has(t.parentId) ? [t.parentId] : [],
    );
    if (parents.length) for (const [id, t] of await getTaxa(db, parents)) taxa.set(id, t);
    return taxa;
  }, [db, key]);
  // Keep the last known taxa while a new id set loads, or if it fails, so lists don't flash empty.
  return latestValue(state) ?? EMPTY;
}
