import type { SQLiteDatabase } from 'expo-sqlite';

import { locate } from '@/db/reference/locate';
import { getRegion } from '@/db/reference/queries';
import type { RegionLevels } from '@/domain/geo/levels';

const NOWHERE: RegionLevels = {
  continentId: null,
  countryId: null,
  admin1Id: null,
  admin2Id: null,
};

/** The regions of a position, else of a country. */
export async function levelsOf(
  ref: SQLiteDatabase,
  pos: { lat: number; lon: number } | null,
  countryId: string | null,
): Promise<RegionLevels> {
  // A place that cannot be worked out never keeps a bird from being saved.
  if (pos) return locate(ref, pos.lat, pos.lon).catch(() => NOWHERE);
  if (!countryId) return NOWHERE;
  const country = await getRegion(ref, countryId);
  return { ...NOWHERE, countryId, continentId: country?.parentId ?? null };
}
