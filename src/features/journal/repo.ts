import { randomUUID } from 'expo-crypto';
import { and, desc, eq, inArray, isNull, ne } from 'drizzle-orm';

import type { JournalDb } from '@/db/journal/client';
import { editedAt } from '@/db/journal/stamp';
import {
  type NewObservation,
  type Observation,
  observation,
  photo,
  site,
} from '@/db/journal/schema';
import { siteAt } from '@/domain/sites/sites';
import { normalizeName } from '@/domain/search/normalize';
import type { PhotoDraft } from '@/features/photos/pickPhoto';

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

export async function updateObservation(
  db: JournalDb,
  id: string,
  patch: Partial<ObservationInput>,
): Promise<void> {
  await db
    .update(observation)
    .set({ ...patch, updatedAt: editedAt(observation.updatedAt) })
    .where(eq(observation.id, id));
}

export function observationById(db: JournalDb, id: string) {
  return db
    .select()
    .from(observation)
    .where(and(eq(observation.id, id), isNull(observation.deletedAt)));
}

export function activeSites(db: JournalDb) {
  return db.select().from(site).where(isNull(site.deletedAt));
}

/**
 * The site to attach to a sighting named `name` at `pos`: one of that name nearby, else a new one.
 * Null without a name, or for a new name without a position.
 */
export async function siteFor(
  db: JournalDb,
  name: string,
  pos: { lat: number; lon: number } | null,
): Promise<string | null> {
  const wanted = normalizeName(name);
  if (!wanted || !pos) return null;
  const same = (await activeSites(db)).filter((s) => normalizeName(s.name) === wanted);
  const known = siteAt(same, pos);
  if (known) return known.id;
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.insert(site).values({ id, name: name.trim(), ...pos, createdAt: now, updatedAt: now });
  return id;
}

/** Photos of these sightings, oldest first. A removed photo stays as an empty row. */
export function photosOf(db: JournalDb, observationIds: string[]) {
  return db
    .select()
    .from(photo)
    .where(and(inArray(photo.observationId, observationIds), ne(photo.uri, '')))
    .orderBy(photo.createdAt);
}

/**
 * Makes `photos` the sighting's photos. Removed ones are emptied, not deleted: restoring a backup
 * only adds missing rows, so a deleted row would bring the photo back.
 */
export async function savePhotos(
  db: JournalDb,
  observationId: string,
  photos: PhotoDraft[],
): Promise<void> {
  const keep = new Set(photos.flatMap((p) => p.id ?? []));
  const gone = (await photosOf(db, [observationId])).filter((p) => !keep.has(p.id));
  if (gone.length)
    await db
      .update(photo)
      .set({ uri: '' })
      .where(
        inArray(
          photo.id,
          gone.map((p) => p.id),
        ),
      );
  const createdAt = new Date().toISOString();
  const added = photos.flatMap((p) =>
    p.id
      ? []
      : {
          id: randomUUID(),
          observationId,
          uri: p.uri,
          width: p.width,
          height: p.height,
          createdAt,
        },
  );
  // One statement: all of them or none, so a retry cannot add some twice.
  if (added.length) await db.insert(photo).values(added);
}

export async function softDelete(db: JournalDb, id: string): Promise<void> {
  const now = new Date().toISOString();
  await db
    .update(observation)
    .set({ deletedAt: now, updatedAt: editedAt(observation.updatedAt, now) })
    .where(eq(observation.id, id));
}

/** Undoes a delete. */
export async function restore(db: JournalDb, id: string): Promise<void> {
  await db
    .update(observation)
    .set({ deletedAt: null, updatedAt: editedAt(observation.updatedAt) })
    .where(eq(observation.id, id));
}

export type { Observation };
