import type { SQLiteDatabase } from 'expo-sqlite';

import { inBBox, pointInGeometry, type Position } from '@/domain/geo/geo';
import { levelsFrom, type RegionLevels } from '@/domain/geo/levels';

import { loadGeometries } from './profile';
import { countriesAt, getRegion, regionsUnder } from './queries';
import type { Region } from './types';

const NONE: RegionLevels = { continentId: null, countryId: null, admin1Id: null, admin2Id: null };

/**
 * Offline reverse geocoding to our regions: country by bounding box then polygon, then the
 * smallest admin unit containing the point. Sea or unknown: all null.
 */
export async function locate(db: SQLiteDatabase, lat: number, lon: number): Promise<RegionLevels> {
  const p: Position = [lon, lat];
  for (const country of await countriesAt(db, lon, lat)) {
    const shapes = await loadGeometries(db, country.id, [country.id]);
    const shape = shapes.get(country.id);
    if (!shape || !pointInGeometry(p, shape)) continue;

    const under = await regionsUnder(db, country.id);
    const candidates = under.filter((r) => r.bbox && inBBox(p, r.bbox));
    const geoms = candidates.length
      ? await loadGeometries(
          db,
          country.id,
          candidates.map((r) => r.id),
        )
      : new Map();
    const leaf = candidates
      .filter((r) => {
        const g = geoms.get(r.id);
        return g && pointInGeometry(p, g);
      })
      .sort((a, b) => (a.level === 'admin2' ? -1 : 0) - (b.level === 'admin2' ? -1 : 0))[0];

    const byId = new Map<string, Region>([
      [country.id, country],
      ...under.map((r) => [r.id, r] as const),
    ]);
    if (country.parentId) {
      const continent = await getRegion(db, country.parentId);
      if (continent) byId.set(continent.id, continent);
    }
    return levelsFrom(leaf?.id ?? country.id, byId);
  }
  return NONE;
}
