import { mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { PIPELINE_ROOT, setMeta } from '../lib/db.ts';

/** App copy of the reference DB: compacted, single file, no WAL. */
export const APP_DB = join(PIPELINE_ROOT, '..', 'assets', 'data', 'reference.db');
export const SCHEMA_VERSION = 1;

export async function runBuild(db: DatabaseSync): Promise<void> {
  setMeta(db, 'schema_version', String(SCHEMA_VERSION));
  setMeta(db, 'built_at', new Date().toISOString());
  db.exec('ANALYZE');
  mkdirSync(join(APP_DB, '..'), { recursive: true });
  // Build next to the asset and swap it in, so a failed build keeps the previous copy.
  const tmp = `${APP_DB}.tmp`;
  rmSync(tmp, { force: true });
  db.prepare('VACUUM INTO ?').run(tmp);
  const out = new DatabaseSync(tmp);
  out.exec('PRAGMA journal_mode = DELETE'); // the source DB is WAL; the asset must not be
  out.close();
  renameSync(tmp, APP_DB);

  const tables = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  const counts = tables.map(({ name }) => {
    const { n } = db.prepare(`SELECT count(*) n FROM "${name}"`).get() as { n: number };
    return `${name} ${n}`;
  });
  console.log(`  ${counts.join(', ')}`);
  console.log(`  ${APP_DB}: ${(statSync(APP_DB).size / 1024 / 1024).toFixed(1)} MB`);
}
