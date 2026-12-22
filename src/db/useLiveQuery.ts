import { getTableName } from 'drizzle-orm';
import type { AnySQLiteSelect, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { journalReleased } from '@/web/oneTab';

/** Changes this close together are read once. */
const TOGETHER_MS = 30;

/**
 * Rows of a query, read again when its table changes. Drizzle's own hook reads again for every
 * changed row, and each read stops the page on the web: merging 500 sightings meant 500 of them.
 */
export function useLiveQuery<T extends Pick<AnySQLiteSelect, '_' | 'then'>>(
  query: T,
  deps: unknown[] = [],
): { data: Awaited<T>; updatedAt: Date | undefined } {
  const [state, setState] = useState<{ data: Awaited<T>; updatedAt: Date | undefined }>({
    data: [] as Awaited<T>,
    updatedAt: undefined,
  });
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The query knows its table, but its type does not say so.
    const { table } = (query as unknown as { config: { table: SQLiteTable } }).config;
    const name = getTableName(table);
    const read = () => {
      timer = undefined;
      if (journalReleased()) return;
      Promise.resolve(query as PromiseLike<Awaited<T>>).then(
        (data) => live && setState({ data, updatedAt: new Date() }),
        (e: unknown) => console.error(`Reading ${name} failed`, e),
      );
    };
    read();
    const listener = addDatabaseChangeListener(({ tableName }) => {
      if (tableName === name) timer ??= setTimeout(read, TOGETHER_MS);
    });
    return () => {
      live = false;
      clearTimeout(timer);
      listener.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
