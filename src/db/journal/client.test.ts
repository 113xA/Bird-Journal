import { migrateWithoutBlocking } from './client';

interface Db {
  exec(sql: string): void;
  prepare(sql: string): { get(): unknown; all(): unknown[] };
}
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as unknown as {
  DatabaseSync: new (path: string) => Db;
};

function open() {
  const db = new DatabaseSync(':memory:');
  const run = () =>
    migrateWithoutBlocking({
      execAsync: async (sql) => db.exec(sql),
      getFirstAsync: async <T>(sql: string) => (db.prepare(sql).get() ?? null) as T | null,
    });
  const count = (sql: string) => db.prepare(sql).all().length;
  const steps = () => count('SELECT * FROM "__drizzle_migrations"');
  const has = (table: string) => count(`SELECT name FROM sqlite_master WHERE name = '${table}'`);
  return { db, run, steps, has };
}

describe('migrateWithoutBlocking', () => {
  it('makes a new journal, and leaves it alone the next time', async () => {
    const { db, run, steps, has } = open();
    await run();
    expect([has('observation'), has('goal')]).toEqual([1, 1]);
    const before = steps();
    db.exec("INSERT INTO setting (key, value) VALUES ('a', '1')");
    await run();
    expect(steps()).toBe(before);
    expect(db.prepare('SELECT * FROM setting').all()).toHaveLength(1);
  });

  it('goes on from where Drizzle left a journal', async () => {
    const { db, run, steps } = open();
    await run();
    // The journal as it was before the last step.
    db.exec('ALTER TABLE name_mapping DROP COLUMN updated_at');
    db.exec("INSERT INTO name_mapping VALUES ('ebird', 'Wryneck', 'wryneck')");
    db.exec(
      'DELETE FROM "__drizzle_migrations" WHERE created_at = (SELECT max(created_at) FROM "__drizzle_migrations")',
    );
    const before = steps();
    await run();
    expect(steps()).toBe(before + 1);
    expect(db.prepare('SELECT * FROM name_mapping').all()).toEqual([
      { origin: 'ebird', raw_name: 'Wryneck', taxon_id: 'wryneck', updated_at: null },
    ]);
  });
});
