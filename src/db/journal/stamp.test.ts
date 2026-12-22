import { SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';

import { nameMapping } from './schema';
import { editedAt } from './stamp';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as unknown as {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): { get(...args: unknown[]): unknown };
  };
};

/** Edits a row saved at `before` on a device whose clock says `now`. */
function edit(before: string | null, now: string) {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE name_mapping (updated_at text)');
  db.prepare('INSERT INTO name_mapping VALUES (?)').get(before);
  const { sql, params } = new SQLiteSyncDialect().sqlToQuery(editedAt(nameMapping.updatedAt, now));
  return (
    db
      .prepare(`UPDATE name_mapping SET updated_at = ${sql} RETURNING updated_at AS at`)
      .get(...params) as { at: string }
  ).at;
}

describe('editedAt', () => {
  const noon = '2026-12-22T12:00:00.000Z';
  it('is now, when the clock is right', () => {
    expect(edit('2026-12-22T11:00:00.000Z', noon)).toBe(noon);
    expect(edit(null, noon)).toBe(noon);
  });
  it('still comes after what it replaces, when the clock is behind', () => {
    expect(edit('2026-12-22T15:30:59.999Z', noon)).toBe('2026-12-22T15:31:00.000Z');
  });
});
