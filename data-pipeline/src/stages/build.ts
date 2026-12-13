import { mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { PIPELINE_ROOT, setMeta } from '../lib/db.ts';
import { buildWeb, CORE_DB } from './web.ts';

/** App copy of the reference DB: compacted, single file, no WAL. */
export const APP_DB = join(PIPELINE_ROOT, '..', 'assets', 'data', 'reference.db');
/** Read by the app to pick the DB file name, so a new build replaces the installed copy. */
export const APP_VERSION_FILE = join(
  PIPELINE_ROOT,
  '..',
  'assets',
  'data',
  'reference-version.json',
);
export const SCHEMA_VERSION = 1;

export async function runBuild(db: DatabaseSync): Promise<void> {
  setMeta(db, 'schema_version', String(SCHEMA_VERSION));
  const builtAt = new Date().toISOString();
  const version = builtAt.replace(/\D/g, '').slice(0, 14);
  setMeta(db, 'built_at', builtAt);
  setMeta(db, 'version', version);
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
  buildWeb(db, version);
  writeFileSync(APP_VERSION_FILE, JSON.stringify({ version, schema: SCHEMA_VERSION }));

  const tables = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  const counts = tables.map(({ name }) => {
    const { n } = db.prepare(`SELECT count(*) n FROM "${name}"`).get() as { n: number };
    return `${name} ${n}`;
  });
  console.log(`  ${counts.join(', ')}`);
  const mb = (f: string) => (statSync(f).size / 1048576).toFixed(1);
  console.log(`  app DB ${mb(APP_DB)} MB, web core DB ${mb(CORE_DB)} MB, version ${version}`);
}
