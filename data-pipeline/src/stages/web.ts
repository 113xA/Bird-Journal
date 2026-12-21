import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';

import { shardOf } from '../../../src/domain/data/shard.ts';
import { PIPELINE_ROOT } from '../lib/db.ts';

const ROOT = join(PIPELINE_ROOT, '..');
/** Served by the Expo web export from public/ (gitignored). */
export const WEB_DATA = join(ROOT, 'public', 'data');
export const CORE_DB = join(ROOT, 'assets', 'data', 'reference-core.db');

/** Aliases kept in the core DB (search and import matching); the others go to the shards. */
const CORE_ALIASES = "('ebird_code', 'ioc')";

/** Heavy tables the web core DB leaves out; they are served as JSON on demand. */
const CORE_DROP = ['profile_section', 'trait', 'thumb', 'region_geom', 'range_cell'];

type Row = Record<string, unknown>;

function groupBy(rows: Row[], key: (r: Row) => string): Map<string, Row[]> {
  const out = new Map<string, Row[]>();
  for (const r of rows) {
    const k = key(r);
    const list = out.get(k);
    if (list) list.push(r);
    else out.set(k, [r]);
  }
  return out;
}

function writeFile(path: string, data: string | Uint8Array): number {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, data);
  return data.length;
}

function buildCoreDb(db: DatabaseSync): void {
  const tmp = `${CORE_DB}.tmp`;
  rmSync(tmp, { force: true });
  db.prepare('VACUUM INTO ?').run(tmp);
  const core = new DatabaseSync(tmp);
  // The bird list shows one photo per species, with its author and license; the rest stays in the
  // shards. thumb_asset marks species that also have a thumbnail file (offline lists).
  core.exec(`
    DELETE FROM media WHERE kind != 'image' OR role != 'hero';
    UPDATE media SET license_url = NULL, source_url = '', extra = NULL,
      thumb_asset = CASE WHEN taxon_id IN (SELECT taxon_id FROM thumb) THEN '1' END;
  `);
  for (const t of CORE_DROP) core.exec(`DELETE FROM ${t}`);
  core.exec(`DELETE FROM taxon_alias WHERE scheme NOT IN ${CORE_ALIASES}`);
  core.exec('PRAGMA journal_mode = DELETE');
  core.exec('VACUUM');
  core.close();
  renameSync(tmp, CORE_DB);
  // Served pre-compressed; the app inflates it with DecompressionStream.
  writeFile(join(WEB_DATA, 'reference-core.db.gz'), gzipSync(readFileSync(CORE_DB), { level: 9 }));
}

/**
 * Web build: a core DB without the heavy per-species and per-region data, plus sharded JSON
 * files and thumbnails the web app fetches the first time a profile or region shape is opened.
 */
export function buildWeb(db: DatabaseSync, version: string): void {
  rmSync(WEB_DATA, { recursive: true, force: true });
  buildCoreDb(db);

  const all = (sql: string) => db.prepare(sql).all() as Row[];
  const byTaxon = (sql: string) => groupBy(all(sql), (r) => String(r.taxon_id));
  const sections = byTaxon(
    'SELECT taxon_id, section, lang, text, source_id, source_url FROM profile_section',
  );
  const traits = byTaxon('SELECT taxon_id, key, min, max, unit, value_text, source_id FROM trait');
  const media = byTaxon('SELECT * FROM media');
  const presence = byTaxon('SELECT * FROM presence_month');
  const links = byTaxon(
    `SELECT taxon_id, scheme, value FROM taxon_alias WHERE scheme NOT IN ${CORE_ALIASES}`,
  );
  const ids = new Set([...sections.keys(), ...traits.keys(), ...media.keys(), ...presence.keys()]);

  const shards = new Map<string, Record<string, unknown>>();
  for (const id of ids) {
    const s = shardOf(id);
    const shard = shards.get(s) ?? {};
    shard[id] = {
      sections: sections.get(id) ?? [],
      traits: traits.get(id) ?? [],
      media: media.get(id) ?? [],
      presence: presence.get(id) ?? [],
      links: Object.fromEntries((links.get(id) ?? []).map((l) => [l.scheme, l.value])),
    };
    shards.set(s, shard);
  }
  let bytes = 0;
  for (const [s, data] of shards) {
    bytes += writeFile(join(WEB_DATA, 'taxa', `${s}.json`), JSON.stringify(data));
  }

  // One file per country (the country and all its admin units): a location lookup reads one file.
  const parent = new Map(
    all('SELECT id, level, parent_id FROM region').map((r) => [String(r.id), r]),
  );
  const countryOf = (id: string): string => {
    let r = parent.get(id);
    while (r && r.level !== 'country' && r.parent_id) r = parent.get(String(r.parent_id));
    return r?.level === 'country' ? String(r.id) : id;
  };
  const geoms = groupBy(all('SELECT region_id id, geojson FROM region_geom'), (r) =>
    countryOf(String(r.id)),
  );
  for (const [country, rows] of geoms) {
    const data = Object.fromEntries(rows.map((r) => [r.id, JSON.parse(String(r.geojson))]));
    bytes += writeFile(join(WEB_DATA, 'regions', `${country}.json`), JSON.stringify(data));
  }

  // Always .jpg: browsers sniff the few PNG thumbnails correctly.
  for (const t of all('SELECT taxon_id, bytes FROM thumb')) {
    const path = join(WEB_DATA, 'thumbs', `${String(t.taxon_id)}.jpg`);
    bytes += writeFile(path, t.bytes as Uint8Array);
  }
  writeFile(join(WEB_DATA, 'version.json'), JSON.stringify({ version }));
  console.log(
    `  web: ${shards.size} taxon shards, ${geoms.size} country shape files, ` +
      `${(bytes / 1048576).toFixed(1)} MB on demand`,
  );
}
