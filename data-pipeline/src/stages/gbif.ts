import type { DatabaseSync } from 'node:sqlite';

import { inTransaction, upsertSource } from '../lib/db.ts';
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

interface RegionCounts {
  total: Map<string, number>;
  monthly: Map<string, Monthly>;
  allTotal: number;
  allMonthly: Monthly;
}

async function regionCounts(filter: string): Promise<RegionCounts> {
  const get = (extra: string) =>
    cachedJson<FacetResponse>(`${BASE}&${filter}${extra}`, { delayMs: 200 });
  const year = await get('');
  const monthly = new Map<string, Monthly>();
  const allMonthly: Monthly = [];
  for (let m = 1; m <= 12; m++) {
    const res = await get(`&month=${m}`);
    allMonthly.push(res.count);
    for (const [key, count] of facetCounts(res)) {
      const months = monthly.get(key) ?? Array<number>(12).fill(0);
      months[m - 1] = count;
      monthly.set(key, months);
    }
  }
  return { total: facetCounts(year), monthly, allTotal: year.count, allMonthly };
}

/**
 * Country species lists, scarcity, monthly presence and derived status from GBIF record counts
 * (records since 2000) for Western Palearctic countries, the WP polygon and GBIF's Europe.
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
    ['C-EU', await regionCounts('continent=EUROPE')],
  ]);
  const countries = [...WP_COUNTRIES].sort();
  for (const [i, c] of countries.entries()) {
    regions.set(c, await regionCounts(`country=${c}`));
    process.stdout.write(`\r  ${i + 1} / ${countries.length} countries`);
  }
  process.stdout.write('\n');
  const resolved = await resolveByName(db, regions, keyToTaxon);
  console.log(`  ${resolved} GBIF species matched by name`);

  const insertSpecies = db.prepare(
    `INSERT OR REPLACE INTO region_species (region_id, taxon_id, status, scarcity, source_id)
     VALUES (?, ?, ?, ?, 'gbif')`,
  );
  const insertPresence = db.prepare(
    `INSERT OR REPLACE INTO presence_month VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  let unmatchedRecords = 0;
  inTransaction(db, () => {
    upsertSource(db, {
      id: 'gbif',
      name: 'GBIF occurrence counts (records since 2000)',
      url: 'https://www.gbif.org/',
      license: 'Aggregated counts of CC0, CC BY and CC BY-NC records',
      attribution: `GBIF.org (${new Date().getFullYear()}), GBIF Occurrence Search API, accessed ${new Date().toISOString().slice(0, 10)}.`,
    });
    db.exec(`DELETE FROM region_species WHERE source_id = 'gbif'; DELETE FROM presence_month;`);
    for (const [regionId, rc] of regions) {
      if (regionId === 'WP') {
        for (const [key, n] of rc.total) if (!keyToTaxon.has(key)) unmatchedRecords += n;
      }
      const totals = sumByTaxon(rc.total, keyToTaxon, (a, b) => a + b);
      const monthly = sumByTaxon(rc.monthly, keyToTaxon, (a, b) => a.map((v, i) => v + b[i]!));
      const scarcity = scarcityByRank(totals);
      for (const [taxonId, total] of totals) {
        const presence = relativePresence(
          monthly.get(taxonId) ?? Array<number>(12).fill(0),
          rc.allMonthly,
        );
        const status = deriveStatus(total, rc.allTotal, presence);
        insertSpecies.run(regionId, taxonId, status, scarcity.get(taxonId) ?? 1);
        insertPresence.run(taxonId, regionId, ...presence.map((v) => Math.round(v * 100)));
      }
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
  for (const key of missing) {
    const sp = await cachedJson<GbifSpecies>(`https://api.gbif.org/v1/species/${key}`);
    const id = sp.canonicalName ? matchGbifName(sp.canonicalName, sp.family ?? null, idx) : null;
    if (id) {
      keyToTaxon.set(key, id);
      n++;
    }
  }
  return n;
}
