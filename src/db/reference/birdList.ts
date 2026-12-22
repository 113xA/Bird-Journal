import type { SQLiteDatabase } from 'expo-sqlite';

import type { ListedBird } from '@/domain/catalog/birdList';

import type { Region } from './types';

/** What a list covers: the whole world, or the species recorded in any of these regions. */
export type ListScope = { world: true } | { world: false; regionIds: string[] };

/** A listed bird with its photo. The address is null when there is none. */
export interface BirdRow extends ListedBird {
  photo: string | null;
  photoBy: string | null;
  photoLicense: string | null;
}

interface Raw {
  id: string;
  sci: string;
  name_fr: string | null;
  name_en: string | null;
  family_fr: string | null;
  family_en: string | null;
  rarity: number | null;
  home_id: string | null;
  home_km: number | null;
  url: string | null;
  author: string | null;
  license: string | null;
}

const COLUMNS = `t.id, t.sci, t.name_fr, t.name_en, t.family_fr, t.family_en, m.url, m.author, m.license`;
const PHOTO = `LEFT JOIN media m ON m.taxon_id = t.id AND m.kind = 'image' AND m.role = 'hero'`;

/**
 * Every species of a list, in family order. Over several regions, each species is rated where it
 * is the least rare (a bare column next to MIN() comes from the row with the minimum). Extinct
 * species are left out of the world list: they can no longer be seen.
 */
export async function birdList(db: SQLiteDatabase, scope: ListScope): Promise<BirdRow[]> {
  const rows = scope.world
    ? await db.getAllAsync<Raw>(
        `SELECT ${COLUMNS}, t.home_rarity rarity, NULL home_id, NULL home_km
         FROM taxon t ${PHOTO}
         WHERE t.rank = 'species' AND COALESCE(t.iucn, '') NOT IN ('EX', 'EW')
         GROUP BY t.id ORDER BY t.sort_order`,
      )
    : await db.getAllAsync<Raw>(
        `SELECT ${COLUMNS}, rs.rarity,
           CASE WHEN rs.home_id = rs.region_id THEN NULL ELSE rs.home_id END home_id, rs.home_km
         FROM (SELECT taxon_id, region_id, home_id, home_km, MIN(rarity) rarity FROM region_species
               WHERE region_id IN (${scope.regionIds.map(() => '?').join(',')}) GROUP BY taxon_id) rs
         JOIN taxon t ON t.id = rs.taxon_id ${PHOTO}
         WHERE t.rank = 'species' GROUP BY t.id ORDER BY t.sort_order`,
        scope.regionIds,
      );
  return rows.map((r) => ({
    id: r.id,
    sci: r.sci,
    nameFr: r.name_fr,
    nameEn: r.name_en,
    familyFr: r.family_fr,
    familyEn: r.family_en,
    rarity: r.rarity,
    homeId: r.home_id,
    homeKm: r.home_id == null ? null : r.home_km,
    photo: r.url,
    photoBy: r.author,
    photoLicense: r.license,
  }));
}

/** How rare a species is on the list of a country, or at home when it is not on that list. */
export async function rarityIn(
  db: SQLiteDatabase,
  taxonId: string,
  countryId: string | null,
): Promise<number | null> {
  const row = await db.getFirstAsync<{ rarity: number | null }>(
    `SELECT COALESCE(rs.rarity, t.home_rarity) rarity FROM taxon t
     LEFT JOIN region_species rs ON rs.taxon_id = t.id AND rs.region_id = ? WHERE t.id = ?`,
    [countryId, taxonId],
  );
  return row?.rarity ?? null;
}

/** Countries that touch this one. An island has none. */
export async function neighborsOf(db: SQLiteDatabase, countryId: string): Promise<string[]> {
  const rows = await db.getAllAsync<{ id: string }>(
    `SELECT to_id id FROM region_distance WHERE from_id = ?1 AND to_id != ?1 AND km = 0`,
    [countryId],
  );
  return rows.map((r) => r.id);
}

/** Countries that have a list, for choosing one. */
export async function listCountries(
  db: SQLiteDatabase,
): Promise<Pick<Region, 'id' | 'parentId' | 'nameFr' | 'nameEn'>[]> {
  const rows = await db.getAllAsync<{
    id: string;
    parent_id: string | null;
    name_fr: string;
    name_en: string;
  }>(
    `SELECT id, parent_id, name_fr, name_en FROM region r WHERE level = 'country'
       AND EXISTS (SELECT 1 FROM region_species WHERE region_id = r.id)`,
  );
  return rows.map((r) => ({
    id: r.id,
    parentId: r.parent_id,
    nameFr: r.name_fr,
    nameEn: r.name_en,
  }));
}
