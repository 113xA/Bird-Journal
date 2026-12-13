import { drizzle } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseAsync } from 'expo-sqlite';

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
  return db;
}

export type JournalDb = Awaited<ReturnType<typeof openJournal>>;
