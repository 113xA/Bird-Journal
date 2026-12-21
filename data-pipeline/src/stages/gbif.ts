import type { DatabaseSync } from 'node:sqlite';

import { inTransaction, setMeta, upsertSource } from '../lib/db.ts';
import {
  buildNameIndex,
  deriveStatus,
  type FacetResponse,
  facetCounts,
  matchGbifName,
  type Monthly,
  relativePresence,
  scarcityByRank,
  sumByTaxon,
} from '../lib/gbif.ts';
import { cachedJson } from '../lib/http.ts';
import { homeCountries } from '../lib/homes.ts';
import { rarityScore } from '../../../src/domain/rarity/score.ts';
import { storeDistances } from './distances.ts';
import { WP_COUNTRIES } from './regions.ts';

const AVES = 212;
/**
 * Classic Western Palearctic, approximated: Atlantic islands to the Urals, Arctic to the Sahara
 * (about 15° N in the west), Middle East to Iraq and Kuwait. Counter-clockwise WKT for GBIF.
 */
export const WP_POLYGON = 'POLYGON((-35 15,20 15,35 22,48 28,48 42,60 48,60 82,-35 82,-35 15))';
const BASE =
  `https://api.gbif.org/v1/occurrence/search?occurrenceStatus=PRESENT&year=2000,${new Date().getFullYear()}` +
  `&taxonKey=${AVES}&facet=speciesKey&facetLimit=5000&limit=0`;

/**
 * Records a species needs to count for the Western Palearctic as a whole. Below this, its 547
 * million records are mostly escapes and misplaced points. Countries keep every species.
 */
const WP_MIN_RECORDS = 200;
/** GBIF never returns more facet values than this at once, whatever `facetLimit` says. */
const FACET_PAGE = 1000;

interface RegionCounts {
  total: Map<string, number>;
  monthly: Map<string, Monthly>;
  allTotal: number;
  allMonthly: Monthly;
}

async function regionCounts(filter: string): Promise<RegionCounts> {
  const get = async (extra: string) => {
    const url = `${BASE}&${filter}${extra}`;
    const first = await cachedJson<FacetResponse>(url, { delayMs: 200 });
    const counts = facetCounts(first);
    for (let offset = FACET_PAGE; counts.size === offset; offset += FACET_PAGE) {
      const next = await cachedJson<FacetResponse>(`${url}&facetOffset=${offset}`, {
        delayMs: 200,
      });
      for (const [key, n] of facetCounts(next)) counts.set(key, n);
    }
    return { count: first.count, counts };
  };
  const year = await get('');
  const monthly = new Map<string, Monthly>();
  const allMonthly: Monthly = [];
  for (let m = 1; m <= 12; m++) {
    const res = await get(`&month=${m}`);
    allMonthly.push(res.count);
    for (const [key, count] of res.counts) {
      const months = monthly.get(key) ?? Array<number>(12).fill(0);
      months[m - 1] = count;
      monthly.set(key, months);
    }
  }
  return { total: year.counts, monthly, allTotal: year.count, allMonthly };
}

/** GBIF's continents, by our region id. */
const CONTINENTS: Record<string, string> = {
  'C-EU': 'EUROPE',
  'C-AS': 'ASIA',
  'C-AF': 'AFRICA',
  'C-NA': 'NORTH_AMERICA',
  'C-SA': 'SOUTH_AMERICA',
  'C-OC': 'OCEANIA',
  'C-AN': 'ANTARCTICA',
};

/**
 * Species lists, scarcity, monthly presence and derived status from GBIF record counts (records
 * since 2000) for every country, every continent and the Western Palearctic polygon.
 */
export async function runGbif(db: DatabaseSync): Promise<void> {
  const keyToTaxon = new Map(
    (
      db.prepare(`SELECT value, taxon_id FROM taxon_alias WHERE scheme = 'gbif'`).all() as {
        value: string;
        taxon_id: string;
      }[]
    ).map((r) => [r.value, r.taxon_id]),
  );
  const regions = new Map<string, RegionCounts>([
    ['WP', await regionCounts(`geometry=${encodeURIComponent(WP_POLYGON)}`)],
  ]);
  for (const [id, continent] of Object.entries(CONTINENTS)) {
    regions.set(id, await regionCounts(`continent=${continent}`));
  }
  const countries = (
    db.prepare(`SELECT id FROM region WHERE level = 'country' ORDER BY id`).all() as {
      id: string;
    }[]
  ).map((r) => r.id);
  for (const [i, c] of countries.entries()) {
    regions.set(c, await regionCounts(`country=${c}`));
    process.stdout.write(`\r  ${i + 1} / ${countries.length} countries`);
  }
  process.stdout.write('\n');
  const resolved = await resolveByName(db, regions, keyToTaxon);
  console.log(`  ${resolved} GBIF species matched by name`);

  // Where June is summer: north of the tropic, and all of the Western Palearctic.
  const boreal = new Set(['WP', 'C-EU', ...WP_COUNTRIES]);
  for (const r of db
    .prepare(`SELECT id, bbox FROM region WHERE level = 'country' AND bbox IS NOT NULL`)
    .all() as { id: string; bbox: string }[]) {
    const [, south, , north] = JSON.parse(r.bbox) as [number, number, number, number];
    if ((south + north) / 2 >= 23.5) boreal.add(r.id);
  }

  const insertSpecies = db.prepare(
    `INSERT OR REPLACE INTO region_species (region_id, taxon_id, status, scarcity, source_id, rarity, home_id, home_km)
     VALUES (?, ?, ?, ?, 'gbif', ?, ?, ?)`,
  );
  const insertPresence = db.prepare(
    `INSERT OR REPLACE INTO presence_month VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  let unmatchedRecords = 0;
  const totalsOf = new Map(
    [...regions].map(([id, rc]) => [id, sumByTaxon(rc.total, keyToTaxon, (a, b) => a + b)]),
  );
  const scarcityOf = new Map([...totalsOf].map(([id, t]) => [id, scarcityByRank(t)]));
  const homes = homeCountries(
    new Map(
      countries.map((c) => [c, { all: regions.get(c)!.allTotal, species: totalsOf.get(c)! }]),
    ),
  );
  const distances = storeDistances(db, countries);
  /** Countries a region is made of: itself, or a continent's. */
  const members = new Map<string, string[]>(countries.map((c) => [c, [c]]));
  members.set(
    'WP',
    countries.filter((c) => WP_COUNTRIES.has(c)),
  );
  for (const id of Object.keys(CONTINENTS)) {
    const rows = db
      .prepare(`SELECT id FROM region WHERE level = 'country' AND parent_id = ?`)
      .all(id) as { id: string }[];
    members.set(
      id,
      rows.map((r) => r.id),
    );
  }
  /** Where a species of a region is at home: there (km 0, its own id) or in the nearest country. */
  const nearestHome = (regionId: string, taxonId: string): { id: string; km: number } | null => {
    const at = homes.get(taxonId);
    if (!at) return null;
    let best: { id: string; km: number } | null = null;
    for (const from of members.get(regionId) ?? []) {
      if (at.has(from)) return { id: regionId, km: 0 };
      for (const to of at) {
        const km = distances.get(from)?.get(to);
        if (km != null && (!best || km < best.km)) best = { id: to, km };
      }
    }
    return best;
  };
  inTransaction(db, () => {
    upsertSource(db, {
      id: 'gbif',
      name: 'GBIF occurrence counts (records since 2000)',
      url: 'https://www.gbif.org/',
      license: 'Aggregated counts of CC0, CC BY and CC BY-NC records',
      attribution: `GBIF.org (${new Date().getFullYear()}), GBIF Occurrence Search API, accessed ${new Date().toISOString().slice(0, 10)}.`,
    });
    setMeta(db, 'wp_countries', JSON.stringify([...WP_COUNTRIES].sort()));
    db.exec(`DELETE FROM region_species WHERE source_id = 'gbif'; DELETE FROM presence_month;`);
    for (const [regionId, rc] of regions) {
      if (regionId === 'WP') {
        for (const [key, n] of rc.total) if (!keyToTaxon.has(key)) unmatchedRecords += n;
      }
      const totals = totalsOf.get(regionId)!;
      const monthly = sumByTaxon(rc.monthly, keyToTaxon, (a, b) => a.map((v, i) => v + b[i]!));
      const scarcity = scarcityOf.get(regionId)!;
      for (const [taxonId, total] of totals) {
        if (regionId === 'WP' && total < WP_MIN_RECORDS) continue;
        const presence = relativePresence(
          monthly.get(taxonId) ?? Array<number>(12).fill(0),
          rc.allMonthly,
        );
        const status = deriveStatus(total, rc.allTotal, presence, boreal.has(regionId));
        const here = scarcity.get(taxonId) ?? 1;
        const home = nearestHome(regionId, taxonId);
        const away =
          home && home.id !== regionId
            ? { km: home.km, scarcity: scarcityOf.get(home.id)!.get(taxonId) ?? 1 }
            : null;
        insertSpecies.run(
          regionId,
          taxonId,
          status,
          here,
          rarityScore(here, away),
          home?.id ?? null,
          home?.km ?? null,
        );
        insertPresence.run(taxonId, regionId, ...presence.map((v) => Math.round(v * 100)));
      }
    }
    db.exec(`UPDATE taxon SET home_id = NULL, home_rarity = NULL`);
    const setHome = db.prepare(`UPDATE taxon SET home_id = ?, home_rarity = ? WHERE id = ?`);
    for (const [taxonId, at] of homes) {
      // The home where it is the least scarce: the World list scores each species there.
      const [id, scarcity] = [...at]
        .map((c) => [c, scarcityOf.get(c)!.get(taxonId) ?? 1] as const)
        .reduce((a, b) => (b[1] < a[1] ? b : a));
      setHome.run(id, rarityScore(scarcity, null), taxonId);
    }
    db.exec(`
      UPDATE taxon SET wp_status = NULL, profile_level = NULL;
      UPDATE taxon SET
        wp_status = CASE rs.status WHEN 'vagrant' THEN 'accidental' ELSE 'regular' END,
        profile_level = CASE rs.status WHEN 'vagrant' THEN 'short' ELSE 'full' END
      FROM region_species rs WHERE rs.taxon_id = taxon.id AND rs.region_id = 'WP';
    `);
  });

  const wp = db
    .prepare(`SELECT wp_status s, count(*) n FROM taxon WHERE wp_status IS NOT NULL GROUP BY 1`)
    .all() as { s: string; n: number }[];
  const wpTotal = regions.get('WP')!.allTotal;
  console.log(
    `  WP: ${wp.map((r) => `${r.s} ${r.n}`).join(', ')}; unmatched records ${(
      (unmatchedRecords / wpTotal) *
      100
    ).toFixed(2)}%`,
  );
}

interface GbifSpecies {
  canonicalName?: string;
  family?: string;
}

/** Adds name-based matches to keyToTaxon for GBIF keys Wikidata did not link. */
async function resolveByName(
  db: DatabaseSync,
  regions: Map<string, RegionCounts>,
  keyToTaxon: Map<string, string>,
): Promise<number> {
  const idx = buildNameIndex(
    db
      .prepare(`SELECT id, sci, rank, parent_id parentId, family_sci familySci FROM taxon`)
      .all() as {
      id: string;
      sci: string;
      rank: string;
      parentId: string | null;
      familySci: string;
    }[],
  );
  const missing = new Set<string>();
  for (const rc of regions.values())
    for (const key of rc.total.keys()) if (!keyToTaxon.has(key)) missing.add(key);
  let n = 0;
  const byName: [string, string][] = [];
  for (const key of missing) {
    const sp = await cachedJson<GbifSpecies>(`https://api.gbif.org/v1/species/${key}`);
    const id = sp.canonicalName ? matchGbifName(sp.canonicalName, sp.family ?? null, idx) : null;
    if (id) {
      keyToTaxon.set(key, id);
      byName.push([key, id]);
      n++;
    }
  }
  // The range map needs one GBIF key per species: the one with the most records.
  const records = (key: string) =>
    Math.max(...[...regions.values()].map((rc) => rc.total.get(key) ?? 0));
  const alias = db.prepare(
    `INSERT INTO taxon_alias (taxon_id, scheme, value) SELECT ?1, 'gbif', ?2
     WHERE NOT EXISTS (SELECT 1 FROM taxon_alias WHERE taxon_id = ?1 AND scheme = 'gbif')`,
  );
  byName.sort((a, b) => records(b[0]) - records(a[0]));
  inTransaction(db, () => {
    for (const [key, id] of byName) alias.run(id, key);
  });
  return n;
}
