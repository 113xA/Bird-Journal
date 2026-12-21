import type { DatabaseSync } from 'node:sqlite';

import { inTransaction, upsertSource } from '../lib/db.ts';
import { cachedJson } from '../lib/http.ts';
import { type InatTaxon, type LicensedPhoto, matchInatTaxon, pickPhoto } from '../lib/inat.ts';

const API = 'https://api.inaturalist.org/v1/taxa';
/** iNaturalist asks for about one request per second. */
const POLITE = { delayMs: 1000 };

interface TaxaResponse {
  results: InatTaxon[];
}

/**
 * Hero photos from iNaturalist for the species Wikidata and Commons have none for. Runs after
 * `media`, which clears every photo.
 */
export async function runPhotos(db: DatabaseSync): Promise<void> {
  const rows = db
    .prepare(
      `SELECT t.id, t.sci FROM taxon t
       WHERE t.rank = 'species' AND NOT EXISTS (
         SELECT 1 FROM media m WHERE m.taxon_id = t.id AND m.role = 'hero' AND m.id NOT LIKE 'inat:%'
       ) ORDER BY t.wp_status IS NULL, t.sort_order`,
    )
    .all() as { id: string; sci: string }[];

  const found: [string, LicensedPhoto][] = [];
  for (const [i, r] of rows.entries()) {
    const search = await cachedJson<TaxaResponse>(
      `${API}?q=${encodeURIComponent(r.sci)}&rank=species&per_page=10`,
      POLITE,
    );
    const taxon = matchInatTaxon(r.sci, search.results);
    if (taxon) {
      const first = taxon.default_photo ? pickPhoto([taxon.default_photo]) : null;
      let photo = first && !first.nc ? first : null;
      if (!photo) {
        const full = await cachedJson<TaxaResponse>(`${API}/${taxon.id}`, POLITE);
        photo = pickPhoto((full.results[0]?.taxon_photos ?? []).map((p) => p.photo)) ?? first;
      }
      if (photo) found.push([r.id, photo]);
    }
    if (i % 25 === 0) process.stdout.write(`\r  ${i + 1} / ${rows.length} species`);
  }
  process.stdout.write('\n');

  const insert = db.prepare(
    `INSERT INTO media (id, taxon_id, kind, role, url, author, license, license_url, source_url, is_nc)
     VALUES (?, ?, 'image', 'hero', ?, ?, ?, ?, ?, ?)`,
  );
  inTransaction(db, () => {
    upsertSource(db, {
      id: 'inaturalist',
      name: 'iNaturalist photos',
      url: 'https://www.inaturalist.org/',
      license: 'Per photo (CC0, CC BY, CC BY-SA, CC BY-NC, CC BY-NC-SA)',
      attribution: 'Photos from iNaturalist; author and license shown with each image.',
    });
    db.exec(`DELETE FROM media WHERE id LIKE 'inat:%'`);
    for (const [id, p] of found) {
      insert.run(
        `inat:${id}`,
        id,
        p.heroUrl,
        p.author,
        p.license,
        p.licenseUrl,
        p.sourceUrl,
        Number(p.nc),
      );
    }
  });
  const nc = found.filter(([, p]) => p.nc).length;
  console.log(`  ${found.length}/${rows.length} photos found, ${nc} non-commercial`);
}
