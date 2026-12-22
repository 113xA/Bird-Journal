import { and, eq } from 'drizzle-orm';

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

/** Settings about this device itself (its copy on Drive, developer mode, sounds): out of every backup. */
export const DEVICE_KEYS = {
  seen: 'drive.seen',
  dirty: 'drive.dirty',
  asked: 'drive.asked',
  dev: 'dev.on',
  sound: 'sound.on',
} as const;

/** Every journal table. */
export async function readTables(db: JournalDb): Promise<Tables> {
  const out = emptyTables();
  for (const name of TABLES) out[name] = await db.select().from(SCHEMA[name]);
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
    for (const name of ['site', 'observation', 'goal', 'photo'] as const) {
      const table = SCHEMA[name];
      for (const r of plan.update[name])
        tx.update(table)
          .set(withoutId(r))
          .where(eq(table.id, String(r.id)))
          .run();
    }
    for (const { origin, rawName, taxonId, updatedAt } of plan.update.nameMapping)
      tx.update(nameMapping)
        .set({ taxonId: String(taxonId), updatedAt: String(updatedAt) })
        .where(
          and(eq(nameMapping.origin, String(origin)), eq(nameMapping.rawName, String(rawName))),
        )
        .run();
  });
}

function withoutId(r: Row): Row {
  const { id: _id, ...rest } = r;
  return rest;
}
