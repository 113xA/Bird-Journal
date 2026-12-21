import type { SQLiteDatabase } from 'expo-sqlite';

import { smallPhotoUrl } from '@/domain/data/photoUrl';
import { rarityScore } from '@/domain/rarity/score';
import { fuzzyMatch, type SearchTerm } from '@/domain/search/fuzzy';
import { normalizeName } from '@/domain/search/normalize';

import { TAXON_COLUMNS, toRegion, toTaxon } from './rows';
import type { Region, ResidenceStatus, Source, TaxonSummary } from './types';

type Raw = Record<string, unknown>;

/**
 * Name search in French, English and Latin, accent-insensitive. Word-start matches only.
 * Order: exact name, then prefix, then word prefix; species before subspecies; WP regulars first.
 */
/** Every searchable name, best-known species first; read once, on the first misspelled query. */
const termsOf = new WeakMap<SQLiteDatabase, Promise<SearchTerm[]>>();

function allTerms(db: SQLiteDatabase): Promise<SearchTerm[]> {
  let terms = termsOf.get(db);
  if (!terms) {
    terms = db.getAllAsync<SearchTerm>(
      `SELECT s.taxon_id id, s.term_norm term FROM search_term s JOIN taxon t ON t.id = s.taxon_id
       LEFT JOIN region_species rs ON rs.taxon_id = t.id AND rs.region_id = 'WP'
       WHERE t.rank = 'species'
       ORDER BY t.wp_status IS NULL, t.wp_status = 'accidental', COALESCE(rs.scarcity, 1), t.sort_order`,
    );
    termsOf.set(db, terms);
    terms.catch(() => termsOf.delete(db));
  }
  return terms;
}

/** Species and subspecies by name in any language; tries near spellings when nothing matches. */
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
  if (rows.length > 0) return rows.map(toTaxon);
  const ids = fuzzyMatch(q, await allTerms(db), limit);
  const taxa = await getTaxa(db, ids);
  return ids.flatMap((id) => taxa.get(id) ?? []);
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

export async function getRegions(db: SQLiteDatabase, ids: string[]): Promise<Map<string, Region>> {
  const rows = await db.getAllAsync<Raw>(
    'SELECT * FROM region WHERE id IN (SELECT value FROM json_each(?))',
    [JSON.stringify(ids)],
  );
  return new Map(rows.map((r) => [String(r.id), toRegion(r)]));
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
  /** 0–100, or null when no home country is known (src/domain/rarity). */
  rarity: number | null;
  atHome: boolean;
  /** Nearest country where the species lives, when it does not live in this region. */
  homeId: string | null;
  homeKm: number | null;
}

export async function checklist(db: SQLiteDatabase, regionId: string): Promise<ChecklistEntry[]> {
  const rows = await db.getAllAsync<Raw>(
    'SELECT taxon_id, status, scarcity, rarity, home_id, home_km FROM region_species WHERE region_id = ?',
    [regionId],
  );
  return rows.map((r) => ({
    taxonId: String(r.taxon_id),
    status: String(r.status) as ResidenceStatus,
    scarcity: Number(r.scarcity),
    rarity: r.rarity == null ? null : Number(r.rarity),
    atHome: r.home_id === regionId,
    homeId: r.home_id == null || r.home_id === regionId ? null : String(r.home_id),
    homeKm: r.home_id == null || r.home_id === regionId ? null : Number(r.home_km),
  }));
}

/**
 * Checklist entries for species never recorded in a country: a first for it, rated by the
 * distance to the nearest country where the species lives.
 */
export async function strays(
  db: SQLiteDatabase,
  countryId: string,
  taxonIds: string[],
): Promise<ChecklistEntry[]> {
  const out: ChecklistEntry[] = [];
  for (const taxonId of taxonIds) {
    const home = await db.getFirstAsync<{ id: string; km: number; scarcity: number }>(
      `SELECT d.to_id id, d.km, rs.scarcity FROM region_distance d
       JOIN region_species rs ON rs.region_id = d.to_id AND rs.taxon_id = ?
       WHERE d.from_id = ? AND rs.home_id = rs.region_id
       ORDER BY d.km, rs.scarcity LIMIT 1`,
      [taxonId, countryId],
    );
    out.push({
      taxonId,
      status: 'vagrant',
      scarcity: 1,
      rarity: home ? rarityScore(null, home) : null,
      atHome: false,
      homeId: home?.id ?? null,
      homeKm: home?.km ?? null,
    });
  }
  return out;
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

/** Address of a small photo, for species with no bundled thumbnail: needs a connection. */
export async function remoteThumb(db: SQLiteDatabase, taxonId: string): Promise<string | null> {
  const r = await db.getFirstAsync<{ url: string }>(
    `SELECT url FROM media WHERE taxon_id = ? AND kind = 'image' AND role = 'hero'`,
    [taxonId],
  );
  return r ? smallPhotoUrl(r.url) : null;
}

/** Countries of the Western Palearctic, the virtual region. */
export async function wpCountryIds(db: SQLiteDatabase): Promise<Set<string>> {
  const r = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM meta WHERE key = 'wp_countries'`,
  );
  return new Set(r ? (JSON.parse(r.value) as string[]) : []);
}

/**
 * Every living species: the checklist of the whole world, each rated in the country where it is
 * the least scarce. Extinct ones can no longer be seen.
 */
export async function worldChecklist(db: SQLiteDatabase): Promise<ChecklistEntry[]> {
  const rows = await db.getAllAsync<Raw>(
    `SELECT id, home_id, home_rarity FROM taxon WHERE rank = 'species' AND COALESCE(iucn, '') NOT IN ('EX', 'EW')
     ORDER BY sort_order`,
  );
  return rows.map((r) => ({
    taxonId: String(r.id),
    status: 'resident',
    scarcity: Number(r.home_rarity ?? 0) / 100,
    rarity: r.home_rarity == null ? null : Number(r.home_rarity),
    atHome: true,
    homeId: r.home_id == null ? null : String(r.home_id),
    homeKm: null,
  }));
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

/** Taxa known by exactly these normalised names. */
export async function taxaNamed(
  db: SQLiteDatabase,
  terms: string[],
): Promise<{ term: string; lang: string; taxonId: string; rank: string }[]> {
  const out = [];
  for (let i = 0; i < terms.length; i += 500) {
    const chunk = terms.slice(i, i + 500);
    out.push(
      ...(await db.getAllAsync<{ term: string; lang: string; taxonId: string; rank: string }>(
        `SELECT s.term_norm term, s.lang, s.taxon_id taxonId, t.rank
         FROM search_term s JOIN taxon t ON t.id = s.taxon_id
         WHERE s.term_norm IN (${chunk.map(() => '?').join(',')})`,
        chunk,
      )),
    );
  }
  return out;
}

/** Species whose Latin name ends with this epithet: where a bird went when its genus changed. */
export async function speciesWithEpithet(
  db: SQLiteDatabase,
  epithet: string,
  limit = 3,
): Promise<TaxonSummary[]> {
  const rows = await db.getAllAsync<Raw>(
    `SELECT ${TAXON_COLUMNS} FROM taxon
     WHERE rank = 'species' AND sci LIKE '% ' || ? || '__'
     ORDER BY wp_status IS NULL, sort_order LIMIT ?`,
    // Endings follow the genus's gender (alba, albus, album): compare without the last two letters.
    [epithet.slice(0, -2), limit],
  );
  return rows.map(toTaxon);
}
