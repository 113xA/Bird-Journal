import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { drizzle as drizzleAsync } from 'drizzle-orm/sqlite-proxy';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import migrations from './migrations/migrations';
import * as schema from './schema';

/**
 * Opens and migrates the journal. Async because the web build runs SQLite in a worker
 * that is not ready at module load.
 */
export async function openJournal() {
  const sqlite = await openDatabaseAsync('journal.db', { enableChangeListener: true });
  const db = drizzle(sqlite, { schema });
  await migrate(db, migrations);
  if (Platform.OS !== 'web') return db;
  // Everything is awaited, so the types of the synchronous driver still hold. A transaction stays
  // synchronous: nothing else can then write in the middle of it.
  return Object.assign(withoutBlocking(sqlite), {
    $client: sqlite,
    transaction: db.transaction.bind(db),
  }) as unknown as typeof db;
}

/**
 * Drizzle's Expo driver is synchronous. On the web that stops the page for every query, and a result
 * over 1 MB fails: a journal of about 4,500 sightings then looked empty.
 */
function withoutBlocking(sqlite: SQLiteDatabase) {
  return drizzleAsync(
    async (sql, params, method) => {
      const statement = await sqlite.prepareAsync(sql);
      try {
        const result = await statement.executeForRawResultAsync(params);
        const rows = method === 'run' ? [] : await result.getAllAsync();
        // For a single row Drizzle wants the row itself.
        return { rows: method === 'get' ? (rows[0] as unknown[]) : rows };
      } finally {
        await statement.finalizeAsync();
      }
    },
    { schema },
  );
}

export type JournalDb = Awaited<ReturnType<typeof openJournal>>;
