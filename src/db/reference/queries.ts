import type { SQLiteDatabase } from 'expo-sqlite';

import { normalizeName } from '@/domain/search/normalize';

import { TAXON_COLUMNS, toRegion, toTaxon } from './rows';
import type { Region, ResidenceStatus, Source, TaxonSummary } from './types';

type Raw = Record<string, unknown>;

/**
 * Name search in French, English and Latin, accent-insensitive. Word-start matches only.
 * Order: exact name, then prefix, then word prefix; species before subspecies; WP regulars first.
 */
export async function searchTaxa(
  db: SQLiteDatabase,
  query: string,
  limit = 30,
): Promise<TaxonSummary[]> {
  const q = normalizeName(query);
  if (q.length < 2) return [];
  const rows = await db.getAllAsync<Raw>(
    `SELECT ${TAXON_COLUMNS.split(', ')
      .map((c) => `t.${c}`)
      .join(', ')},
       MIN(CASE WHEN s.term_norm = ?1 OR REPLACE(s.term_norm, ' ', '') = ?3 THEN 0 ELSE 1 END) score,
       MAX(s.weight) weight
     FROM search_term s JOIN taxon t ON t.id = s.taxon_id
     LEFT JOIN region_species rs ON rs.taxon_id = t.id AND rs.region_id = 'WP'
     WHERE s.term_norm LIKE ?1 || '%' OR s.term_norm LIKE '% ' || ?1 || '%'
       -- "rouge-gorge" finds "Rougegorge", "rougegorge" finds "Rouge-gorge"
       OR REPLACE(s.term_norm, ' ', '') LIKE ?3 || '%'
     GROUP BY t.id
     ORDER BY score, t.rank = 'subspecies', t.wp_status IS NULL, t.wp_status = 'accidental',
       weight DESC, COALESCE(rs.scarcity, 1), t.sort_order
     LIMIT ?2`,
    [q, limit, q.replace(/ /g, '')],
  );
  return rows.map(toTaxon);
}

export async function getTaxa(
  db: SQLiteDatabase,
  ids: string[],
): Promise<Map<string, TaxonSummary>> {
  const out = new Map<string, TaxonSummary>();
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const rows = await db.getAllAsync<Raw>(
      `SELECT ${TAXON_COLUMNS} FROM taxon WHERE id IN (${chunk.map(() => '?').join(',')})`,
      chunk,
    );
    for (const r of rows) out.set(String(r.id), toTaxon(r));
  }
  return out;
}

export async function getTaxon(db: SQLiteDatabase, id: string): Promise<TaxonSummary | null> {
  return (await getTaxa(db, [id])).get(id) ?? null;
}

export async function subspeciesOf(db: SQLiteDatabase, speciesId: string): Promise<TaxonSummary[]> {
  const rows = await db.getAllAsync<Raw>(
    `SELECT ${TAXON_COLUMNS} FROM taxon WHERE parent_id = ? ORDER BY sort_order`,
    [speciesId],
  );
  return rows.map(toTaxon);
}

/**
 * Species likely in a region this month: present (not vagrant) and recorded in at least 25% of
 * the peak month's level. Most frequent first.
 */
export async function likelySpecies(
  db: SQLiteDatabase,
  regionId: string,
  month: number,
  limit = 30,
): Promise<TaxonSummary[]> {
  const col = `m${String(month).padStart(2, '0')}`;
  const rows = await db.getAllAsync<Raw>(
    `SELECT ${TAXON_COLUMNS.split(', ')
      .map((c) => `t.${c}`)
      .join(', ')}
     FROM region_species rs
     JOIN presence_month p ON p.taxon_id = rs.taxon_id AND p.region_id = rs.region_id
     JOIN taxon t ON t.id = rs.taxon_id
     WHERE rs.region_id = ? AND rs.status != 'vagrant' AND p.${col} >= 25
     ORDER BY rs.scarcity, p.${col} DESC
     LIMIT ?`,
    [regionId, limit],
  );
  return rows.map(toTaxon);
}

export async function getRegion(db: SQLiteDatabase, id: string): Promise<Region | null> {
  const r = await db.getFirstAsync<Raw>('SELECT * FROM region WHERE id = ?', [id]);
  return r ? toRegion(r) : null;
}

export async function childRegions(db: SQLiteDatabase, parentId: string | null): Promise<Region[]> {
  const rows = parentId
    ? await db.getAllAsync<Raw>('SELECT * FROM region WHERE parent_id = ? ORDER BY name_fr', [
        parentId,
      ])
    : await db.getAllAsync<Raw>(
        `SELECT * FROM region WHERE parent_id IS NULL ORDER BY level != 'virtual', name_fr`,
      );
  return rows.map(toRegion);
}

/** Countries whose bounding box contains the point: candidates for a polygon test. */
export async function countriesAt(db: SQLiteDatabase, lon: number, lat: number): Promise<Region[]> {
  const rows = await db.getAllAsync<Raw>(
    `SELECT * FROM region WHERE level = 'country' AND bbox IS NOT NULL
       AND json_extract(bbox, '$[0]') <= ?1 AND json_extract(bbox, '$[2]') >= ?1
       AND json_extract(bbox, '$[1]') <= ?2 AND json_extract(bbox, '$[3]') >= ?2`,
    [lon, lat],
  );
  return rows.map(toRegion);
}

/** All descendants of a country (admin1 and admin2). */
export async function regionsUnder(db: SQLiteDatabase, countryId: string): Promise<Region[]> {
  const rows = await db.getAllAsync<Raw>(
    `WITH RECURSIVE d(id) AS (SELECT id FROM region WHERE parent_id = ?
       UNION ALL SELECT r.id FROM region r JOIN d ON r.parent_id = d.id)
     SELECT r.* FROM region r JOIN d ON d.id = r.id`,
    [countryId],
  );
  return rows.map(toRegion);
}

export interface ChecklistEntry {
  taxonId: string;
  status: ResidenceStatus;
  scarcity: number;
}

export async function checklist(db: SQLiteDatabase, regionId: string): Promise<ChecklistEntry[]> {
  const rows = await db.getAllAsync<Raw>(
    'SELECT taxon_id, status, scarcity FROM region_species WHERE region_id = ?',
    [regionId],
  );
  return rows.map((r) => ({
    taxonId: String(r.taxon_id),
    status: String(r.status) as ResidenceStatus,
    scarcity: Number(r.scarcity),
  }));
}

export async function sources(db: SQLiteDatabase): Promise<Source[]> {
  return db.getAllAsync<Source>(
    'SELECT id, name, url, license, attribution FROM source ORDER BY name',
  );
}

/** Monthly presence, percent of the peak month (0–100), or null when unknown. */
export async function presenceFor(
  db: SQLiteDatabase,
  taxonId: string,
  regionId: string,
): Promise<number[] | null> {
  const r = await db.getFirstAsync<Raw>(
    'SELECT * FROM presence_month WHERE taxon_id = ? AND region_id = ?',
    [taxonId, regionId],
  );
  if (!r) return null;
  return Array.from({ length: 12 }, (_, i) => Number(r[`m${String(i + 1).padStart(2, '0')}`] ?? 0));
}

/** Countries with GBIF checklists: the Western Palearctic set. */
export async function wpCountryIds(db: SQLiteDatabase): Promise<Set<string>> {
  const rows = await db.getAllAsync<Raw>(
    `SELECT DISTINCT rs.region_id id FROM region_species rs
     JOIN region r ON r.id = rs.region_id WHERE r.level = 'country'`,
  );
  return new Set(rows.map((r) => String(r.id)));
}

/** Checklist sizes (vagrants optional) for several regions at once. */
export async function checklistSizes(
  db: SQLiteDatabase,
  regionIds: string[],
  includeVagrants: boolean,
): Promise<Map<string, number>> {
  if (!regionIds.length) return new Map();
  const rows = await db.getAllAsync<Raw>(
    `SELECT region_id, count(*) n FROM region_species
     WHERE region_id IN (${regionIds.map(() => '?').join(',')}) ${includeVagrants ? '' : "AND status != 'vagrant'"}
     GROUP BY region_id`,
    regionIds,
  );
  return new Map(rows.map((r) => [String(r.region_id), Number(r.n)]));
}

/**
 * For [regionId, taxonId] pairs, counts per region how many taxa are on that region's checklist
 * (vagrants optional, same filter as `checklistSizes`). Regions with no match are absent.
 */
export async function checklistSeenCounts(
  db: SQLiteDatabase,
  pairs: [string, string][],
  includeVagrants: boolean,
): Promise<Map<string, number>> {
  if (!pairs.length) return new Map();
  const rows = await db.getAllAsync<Raw>(
    `SELECT rs.region_id, count(*) n
     FROM json_each(?) j
     JOIN region_species rs
       ON rs.region_id = json_extract(j.value, '$[0]') AND rs.taxon_id = json_extract(j.value, '$[1]')
     ${includeVagrants ? '' : "WHERE rs.status != 'vagrant'"}
     GROUP BY rs.region_id`,
    [JSON.stringify(pairs)],
  );
  return new Map(rows.map((r) => [String(r.region_id), Number(r.n)]));
}
