import type { SQLiteDatabase } from 'expo-sqlite';

import { type Geometry, inBBox, pointInGeometry, type Position } from '@/domain/geo/geo';
import { levelsFrom, type RegionLevels } from '@/domain/geo/levels';

import { loadGeometries } from './profile';
import { countriesAt, getRegion, regionsUnder } from './queries';
import type { Region } from './types';

const NONE: RegionLevels = { continentId: null, countryId: null, admin1Id: null, admin2Id: null };

/** Remembers the result of an async function per key. */
function memo<T>(load: (key: string) => Promise<T>): (key: string) => Promise<T> {
  const seen = new Map<string, Promise<T>>();
  return (key) => {
    const hit = seen.get(key) ?? load(key);
    seen.set(key, hit);
    return hit;
  };
}

/**
 * Offline reverse geocoding to our regions: country by bounding box then polygon, then the
 * smallest admin unit containing the point. Sea or unknown: all null. Keeps the shapes it loads,
 * so use one locator for a batch and drop it afterwards.
 */
export function createLocator(
  db: SQLiteDatabase,
): (lat: number, lon: number) => Promise<RegionLevels> {
  const shapes = new Map<string, Geometry | null>();
  const shapesOf = async (countryId: string, ids: string[]) => {
    const missing = ids.filter((id) => !shapes.has(id));
    if (missing.length > 0) {
      const loaded = await loadGeometries(db, countryId, missing);
      for (const id of missing) shapes.set(id, loaded.get(id) ?? null);
    }
  };
  const contains = (id: string, p: Position) => {
    const shape = shapes.get(id);
    return shape != null && pointInGeometry(p, shape);
  };
  const under = memo((countryId) => regionsUnder(db, countryId));
  const region = memo((id) => getRegion(db, id));

  return async (lat, lon) => {
    const p: Position = [lon, lat];
    for (const country of await countriesAt(db, lon, lat)) {
      await shapesOf(country.id, [country.id]);
      if (!contains(country.id, p)) continue;

      const inside = await under(country.id);
      const candidates = inside.filter((r) => r.bbox && inBBox(p, r.bbox));
      await shapesOf(
        country.id,
        candidates.map((r) => r.id),
      );
      const leaf = candidates
        .filter((r) => contains(r.id, p))
        .sort((a, b) => (a.level === 'admin2' ? -1 : 0) - (b.level === 'admin2' ? -1 : 0))[0];

      const byId = new Map<string, Region>([
        [country.id, country],
        ...inside.map((r) => [r.id, r] as const),
      ]);
      if (country.parentId) {
        const continent = await region(country.parentId);
        if (continent) byId.set(continent.id, continent);
      }
      return levelsFrom(leaf?.id ?? country.id, byId);
    }
    return NONE;
  };
}

export const locate = (db: SQLiteDatabase, lat: number, lon: number) => createLocator(db)(lat, lon);
