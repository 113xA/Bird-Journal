import { deserializeDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { REFERENCE_VERSION } from './version';

/**
 * Web: a gzipped core DB (no profiles or shapes), cached by the service worker, inflated in
 * memory. The version query string makes each data build a new cache entry.
 */
export async function openReferenceDb(): Promise<SQLiteDatabase> {
  const res = await fetch(`/data/reference-core.db.gz?v=${REFERENCE_VERSION}`);
  if (!res.ok || !res.body) throw new Error(`Reference data unavailable (${res.status})`);
  const inflated = res.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(inflated).arrayBuffer());
  return deserializeDatabaseAsync(bytes);
}
