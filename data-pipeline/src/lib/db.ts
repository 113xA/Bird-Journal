import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { ADDED_COLUMNS, REFERENCE_SCHEMA } from '../schema.ts';

export const PIPELINE_ROOT = join(import.meta.dirname, '..', '..');
export const OUT_DB = join(PIPELINE_ROOT, 'out', 'reference.db');

export function openReferenceDb(path = OUT_DB): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  // Stages may run side by side: wait for the other's write instead of failing.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 60000;');
  db.exec(REFERENCE_SCHEMA);
  for (const [table, column, type] of ADDED_COLUMNS) {
    const has = db.prepare(`SELECT 1 FROM pragma_table_info(?) WHERE name = ?`).get(table, column);
    if (!has) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
  return db;
}

export interface SourceRecord {
  id: string;
  name: string;
  url: string;
  license: string;
  attribution: string;
}

export function upsertSource(db: DatabaseSync, s: SourceRecord): void {
  db.prepare(
    `INSERT INTO source (id, name, url, license, attribution, retrieved_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, url = excluded.url,
       license = excluded.license, attribution = excluded.attribution,
       retrieved_at = excluded.retrieved_at`,
  ).run(s.id, s.name, s.url, s.license, s.attribution, new Date().toISOString());
}

export function setMeta(db: DatabaseSync, key: string, value: string): void {
  db.prepare(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}

/** Runs fn inside one transaction; rolls back on error. */
export function inTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
