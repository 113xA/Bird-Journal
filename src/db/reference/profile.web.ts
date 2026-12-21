import type { SQLiteDatabase } from 'expo-sqlite';

import { shardOf } from '@/domain/data/shard';
import type { Geometry } from '@/domain/geo/geo';

import { remoteThumb } from './queries';
import { toMedia, toSection, toTrait } from './rows';
import type { Profile } from './types';
import { REFERENCE_VERSION } from './version';

type Raw = Record<string, unknown>;
interface ShardEntry {
  sections: Raw[];
  traits: Raw[];
  media: Raw[];
  links: Record<string, string>;
}

const cache = new Map<string, Promise<unknown>>();
/** Fetched once per session; the service worker keeps them across sessions and offline. */
function getJson<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(`/data/${path}?v=${REFERENCE_VERSION}`).then((r) => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.json() as Promise<unknown>;
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p as Promise<T>;
}

const EMPTY: ShardEntry = { sections: [], traits: [], media: [], links: {} };

/** Web: profile data is fetched from the species' JSON shard on first open. */
export async function loadProfile(_db: SQLiteDatabase, taxonId: string): Promise<Profile> {
  const shard = await getJson<Record<string, ShardEntry>>(`taxa/${shardOf(taxonId)}.json`);
  const e = shard[taxonId] ?? EMPTY;
  return {
    sections: e.sections.map(toSection),
    traits: e.traits.map(toTrait),
    media: e.media.map(toMedia),
    links: e.links,
  };
}

export async function loadGeometries(
  _db: SQLiteDatabase,
  countryId: string,
  ids: string[],
): Promise<Map<string, Geometry>> {
  const file = await getJson<Record<string, Geometry>>(`regions/${countryId}.json`);
  return new Map(ids.flatMap((id) => (file[id] ? [[id, file[id]] as const] : [])));
}

/**
 * The web core keeps a photo address only for species without a bundled thumbnail; the others
 * (Western Palearctic) have a static file.
 */
export async function thumbUri(db: SQLiteDatabase, taxonId: string): Promise<string | null> {
  const remote = await remoteThumb(db, taxonId);
  if (remote) return remote;
  const r = await db.getFirstAsync<{ wp_status: string | null }>(
    'SELECT wp_status FROM taxon WHERE id = ?',
    [taxonId],
  );
  return r?.wp_status ? `/data/thumbs/${taxonId}.jpg?v=${REFERENCE_VERSION}` : null;
}
