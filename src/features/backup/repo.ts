import { eq } from 'drizzle-orm';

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
import { type MergePlan, type Row, TABLES, type Tables } from '@/domain/backup/snapshot';

const SCHEMA = { site, observation, photo, importBatch, nameMapping, badgeAward, goal, setting };

/** Keeps each INSERT well under SQLite's bound-parameter limit. */
const CHUNK = 200;

export async function readTables(db: JournalDb): Promise<Tables> {
  const [s, o, p, i, n, b, g, st] = await Promise.all([
    db.select().from(site),
    db.select().from(observation),
    db.select().from(photo),
    db.select().from(importBatch),
    db.select().from(nameMapping),
    db.select().from(badgeAward),
    db.select().from(goal),
    db.select().from(setting),
  ]);
  return {
    site: s,
    observation: o,
    photo: p,
    importBatch: i,
    nameMapping: n,
    badgeAward: b,
    goal: g,
    setting: st,
  };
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
