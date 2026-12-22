import { eq, getTableColumns, getTableName } from 'drizzle-orm';

import type { JournalDb } from '@/db/journal/client';
import {
  badgeAward,
  goal,
  importBatch,
  nameMapping,
  observation,
  photo,
  setting,
  site,
} from '@/db/journal/schema';
import {
  emptyTables,
  type MergePlan,
  type Row,
  TABLES,
  type Tables,
} from '@/domain/backup/snapshot';

const SCHEMA = { site, observation, photo, importBatch, nameMapping, badgeAward, goal, setting };

/** Keeps each INSERT well under SQLite's bound-parameter limit. */
const CHUNK = 200;

/** Settings about this device's own copy on Drive: they stay out of every backup. */
export const DEVICE_KEYS = { seen: 'drive.seen', dirty: 'drive.dirty' } as const;

/**
 * Every journal table. Read without Drizzle, whose reads are synchronous: on the web those stop the
 * page and cannot return more than 1 MB, which a few photos exceed.
 */
export async function readTables(db: JournalDb): Promise<Tables> {
  const out = emptyTables();
  for (const name of TABLES) {
    const table = SCHEMA[name];
    const columns = Object.entries(getTableColumns(table));
    const rows = await db.$client.getAllAsync<Row>(`SELECT * FROM "${getTableName(table)}"`);
    out[name] = rows.map((r) =>
      Object.fromEntries(
        columns.map(([key, c]) => [
          key,
          r[c.name] == null ? null : c.mapFromDriverValue(r[c.name]),
        ]),
      ),
    );
  }
  const own: string[] = Object.values(DEVICE_KEYS);
  out.setting = out.setting.filter((r) => !own.includes(String(r.key)));
  return out;
}

/** Applies a merge plan atomically: all of it or nothing. */
export function applyMerge(db: JournalDb, plan: MergePlan): void {
  db.transaction((tx) => {
    for (const name of TABLES) {
      const table = SCHEMA[name];
      const rows = plan.insert[name];
      for (let i = 0; i < rows.length; i += CHUNK) {
        // Rows come from a validated backup of this same schema.
        tx.insert(table)
          .values(rows.slice(i, i + CHUNK) as (typeof table.$inferInsert)[])
          .run();
      }
    }
    for (const r of plan.update.site) {
      tx.update(site)
        .set(withoutId(r))
        .where(eq(site.id, String(r.id)))
        .run();
    }
    for (const r of plan.update.observation) {
      tx.update(observation)
        .set(withoutId(r))
        .where(eq(observation.id, String(r.id)))
        .run();
    }
  });
}

function withoutId(r: Row): Row {
  const { id: _id, ...rest } = r;
  return rest;
}
