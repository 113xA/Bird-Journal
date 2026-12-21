import type { DatabaseSync } from 'node:sqlite';

import {
  type CommonsImage,
  type CommonsPage,
  parseCommonsPage,
  QUALITY_CATEGORIES,
} from '../lib/commons.ts';
import { inTransaction, upsertSource } from '../lib/db.ts';
import { cachedFetch, cachedJson } from '../lib/http.ts';

const API = 'https://commons.wikimedia.org/w/api.php';
const BATCH = 50;

interface QueryResponse {
  query?: { pages: CommonsPage[]; normalized?: { from: string; to: string }[] };
}

/**
 * Hero photos from the Wikidata P18 image of each species, filtered to free licenses.
 * Western Palearctic species also get a 120 px thumbnail bundled in the database.
 */
export async function runMedia(db: DatabaseSync): Promise<void> {
  const rows = db
    .prepare(
      `SELECT a.taxon_id id, a.value file, t.profile_level level FROM taxon_alias a
       JOIN taxon t ON t.id = a.taxon_id WHERE a.scheme = 'commons_p18' ORDER BY t.sort_order`,
    )
    .all() as { id: string; file: string; level: string | null }[];

  const byFile = new Map<string, CommonsImage>();
  for (let i = 0; i < rows.length; i += BATCH) {
    const titles = rows.slice(i, i + BATCH).map((r) => `File:${r.file}`);
    const res = await cachedJson<QueryResponse>(
      `${API}?action=query&format=json&formatversion=2&prop=imageinfo|categories` +
        `&iiprop=url|extmetadata|mime&iiurlwidth=120` +
        `&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist|Credit` +
        `&clcategories=${encodeURIComponent(QUALITY_CATEGORIES.join('|'))}&cllimit=max` +
        `&titles=${encodeURIComponent(titles.join('|'))}`,
      { delayMs: 200 },
    );
    for (const page of res.query?.pages ?? []) {
      const img = parseCommonsPage(page);
      if (img) byFile.set(img.file, img);
    }
    process.stdout.write(`\r  ${Math.min(i + BATCH, rows.length)} / ${rows.length} files`);
  }
  process.stdout.write('\n');

  // Commons normalizes underscores to spaces in titles.
  const freeImage = (file: string) => byFile.get(file) ?? byFile.get(file.replace(/_/g, ' '));
  // One picture on several species cannot be right for all of them: a coin stands in for two doves.
  // None of them gets it; `photos` then looks for one of each species.
  const uses = new Map<string, number>();
  for (const r of rows) {
    const url = freeImage(r.file)?.sourceUrl;
    if (url) uses.set(url, (uses.get(url) ?? 0) + 1);
  }
  const imageFor = (file: string) => {
    const img = freeImage(file);
    return img && uses.get(img.sourceUrl) === 1 ? img : undefined;
  };
  const thumbs: [string, Buffer, string][] = [];
  for (const r of rows) {
    const img = imageFor(r.file);
    if (!r.level || !img?.thumbUrl) continue;
    const mime = /\.png$/i.test(img.thumbUrl) ? 'image/png' : 'image/jpeg';
    thumbs.push([r.id, await cachedFetch(img.thumbUrl, { delayMs: 100 }), mime]);
  }

  const insertMedia = db.prepare(
    `INSERT INTO media (id, taxon_id, kind, role, url, thumb_asset, author, license, license_url,
       source_url, is_ai, is_nc, extra) VALUES (?, ?, 'image', 'hero', ?, ?, ?, ?, ?, ?, 0, 0, ?)`,
  );
  const insertThumb = db.prepare(`INSERT INTO thumb (taxon_id, mime, bytes) VALUES (?, ?, ?)`);
  inTransaction(db, () => {
    upsertSource(db, {
      id: 'commons',
      name: 'Wikimedia Commons',
      url: 'https://commons.wikimedia.org/',
      license: 'Per file (CC0, public domain, CC BY, CC BY-SA)',
      attribution: 'Photos from Wikimedia Commons; author and license shown with each image.',
    });
    db.exec(`DELETE FROM media WHERE kind = 'image' AND is_ai = 0; DELETE FROM thumb;`);
    const thumbIds = new Set(thumbs.map(([id]) => id));
    for (const r of rows) {
      const img = imageFor(r.file);
      if (!img) continue;
      insertMedia.run(
        `commons:${r.id}`,
        r.id,
        img.heroUrl,
        thumbIds.has(r.id) ? 'db' : null,
        img.author,
        img.license,
        img.licenseUrl,
        img.sourceUrl,
        JSON.stringify({ featured: img.featured }),
      );
    }
    for (const [id, bytes, mime] of thumbs) insertThumb.run(id, mime, bytes);
  });
  const kb = thumbs.reduce((n, [, b]) => n + b.length, 0) / 1024;
  console.log(
    `  ${byFile.size}/${rows.length} free images; ${thumbs.length} thumbnails (${kb.toFixed(0)} KB)`,
  );
}
