import { randomUUID } from 'expo-crypto';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';

import type { JournalDb } from '@/db/journal/client';
import { type NewObservation, type Observation, observation } from '@/db/journal/schema';

export type ObservationInput = Omit<NewObservation, 'id' | 'createdAt' | 'updatedAt'>;

/** ISO 8601 with the device's local offset, e.g. 2026-05-01T08:12:00+02:00. */
export function localIso(d: Date): string {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  const local = new Date(d.getTime() + off * 60_000).toISOString().slice(0, 19);
  return `${local}${sign}${pad(off / 60)}:${pad(off % 60)}`;
}

export async function addObservation(db: JournalDb, input: ObservationInput): Promise<string> {
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.insert(observation).values({ ...input, id, createdAt: now, updatedAt: now });
  return id;
}

export function activeObservations(db: JournalDb) {
  return db
    .select()
    .from(observation)
    .where(isNull(observation.deletedAt))
    .orderBy(desc(observation.observedAt));
}

export function observationsOf(db: JournalDb, taxonIds: string[]) {
  return db
    .select()
    .from(observation)
    .where(and(isNull(observation.deletedAt), inArray(observation.taxonId, taxonIds)))
    .orderBy(desc(observation.observedAt));
}

export async function softDelete(db: JournalDb, id: string): Promise<void> {
  const now = new Date().toISOString();
  await db
    .update(observation)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(observation.id, id));
}

export type { Observation };
