import type { SQLiteDatabase } from 'expo-sqlite';

import type { Geometry } from '@/domain/geo/geo';

import { remoteThumb } from './queries';
import { toMedia, toSection, toTrait } from './rows';
import type { Profile } from './types';

type Raw = Record<string, unknown>;

/** Native: profile data lives in the bundled reference DB. */
export async function loadProfile(db: SQLiteDatabase, taxonId: string): Promise<Profile> {
  const [sections, traits, media, links] = await Promise.all([
    db.getAllAsync<Raw>('SELECT * FROM profile_section WHERE taxon_id = ?', [taxonId]),
    db.getAllAsync<Raw>('SELECT * FROM trait WHERE taxon_id = ?', [taxonId]),
    db.getAllAsync<Raw>('SELECT * FROM media WHERE taxon_id = ?', [taxonId]),
    db.getAllAsync<Raw>('SELECT scheme, value FROM taxon_alias WHERE taxon_id = ?', [taxonId]),
  ]);
  return {
    sections: sections.map(toSection),
    traits: traits.map(toTrait),
    media: media.map(toMedia),
    links: Object.fromEntries(links.map((l) => [String(l.scheme), String(l.value)])),
  };
}

export async function loadGeometries(
  db: SQLiteDatabase,
  _countryId: string,
  ids: string[],
): Promise<Map<string, Geometry>> {
  const rows = await db.getAllAsync<Raw>(
    `SELECT region_id, geojson FROM region_geom WHERE region_id IN (${ids.map(() => '?').join(',')})`,
    ids,
  );
  return new Map(rows.map((r) => [String(r.region_id), JSON.parse(String(r.geojson)) as Geometry]));
}

/** Bundled thumbnail as a data URI, else a small photo online, else null. */
export async function thumbUri(db: SQLiteDatabase, taxonId: string): Promise<string | null> {
  const r = await db.getFirstAsync<{ mime: string; bytes: Uint8Array }>(
    'SELECT mime, bytes FROM thumb WHERE taxon_id = ?',
    [taxonId],
  );
  if (!r) return remoteThumb(db, taxonId);
  let bin = '';
  for (let i = 0; i < r.bytes.length; i++) bin += String.fromCharCode(r.bytes[i]!);
  return `data:${r.mime};base64,${btoa(bin)}`;
}
