import { randomUUID } from 'expo-crypto';
import { asc, eq, isNull } from 'drizzle-orm';

import type { JournalDb } from '@/db/journal/client';
import { goal } from '@/db/journal/schema';
import { editedAt } from '@/db/journal/stamp';
import type { Goal } from '@/domain/goals/goals';

export function activeGoals(db: JournalDb) {
  return db.select().from(goal).where(isNull(goal.deletedAt)).orderBy(asc(goal.createdAt));
}

export async function addGoal(db: JournalDb, g: Omit<Goal, 'id'>): Promise<string> {
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.insert(goal).values({ ...g, id, createdAt: now, updatedAt: now });
  return id;
}

/** Soft delete, so a backup merge does not bring the goal back. */
export async function removeGoal(db: JournalDb, id: string): Promise<void> {
  const now = new Date().toISOString();
  await db
    .update(goal)
    .set({ deletedAt: now, updatedAt: editedAt(goal.updatedAt, now) })
    .where(eq(goal.id, id));
}
