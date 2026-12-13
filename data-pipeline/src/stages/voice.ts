import type { DatabaseSync } from 'node:sqlite';

import { inTransaction, upsertSource } from '../lib/db.ts';
import { cachedJson } from '../lib/http.ts';
import { pickVoices, type Voice, type XcResponse } from '../lib/xenocanto.ts';

const API = 'https://xeno-canto.org/api/3/recordings';

/** Best song and call from xeno-canto for Western Palearctic species (streamed, not bundled). */
export async function runVoice(db: DatabaseSync): Promise<void> {
  const key = process.env.XENO_CANTO_KEY;
  if (!key) {
    console.log('  XENO_CANTO_KEY missing in data-pipeline/.env: stage skipped');
    return;
  }
  const taxa = db
    .prepare(
      `SELECT t.id, t.sci, a.value ioc FROM taxon t
       LEFT JOIN taxon_alias a ON a.taxon_id = t.id AND a.scheme = 'ioc'
       WHERE t.profile_level IS NOT NULL ORDER BY t.sort_order`,
    )
    .all() as { id: string; sci: string; ioc: string | null }[];

  const search = async (sci: string, quality: string) => {
    const query = encodeURIComponent(`sp:"${sci.toLowerCase()}" q:${quality}`);
    const res = await cachedJson<XcResponse>(`${API}?query=${query}&per_page=100&key=${key}`, {
      delayMs: 300,
    });
    return res.recordings ?? [];
  };

  const found: [string, Voice][] = [];
  for (const [i, t] of taxa.entries()) {
    const names = [t.sci, ...(t.ioc && t.ioc !== t.sci ? [t.ioc] : [])];
    let voices: Voice[] = [];
    for (const name of names) {
      voices = pickVoices(await search(name, 'A'));
      if (voices.length < 2)
        voices = pickVoices([...(await search(name, 'A')), ...(await search(name, 'B'))]);
      if (voices.length > 0) break;
    }
    for (const v of voices) found.push([t.id, v]);
    if (i % 25 === 0) process.stdout.write(`\r  ${i + 1} / ${taxa.length} species`);
  }
  process.stdout.write('\n');

  const insert = db.prepare(
    `INSERT OR REPLACE INTO media (id, taxon_id, kind, role, url, thumb_asset, author, license,
       license_url, source_url, is_ai, is_nc, extra) VALUES (?, ?, 'audio', ?, ?, NULL, ?, ?, ?, ?, 0, ?, ?)`,
  );
  inTransaction(db, () => {
    upsertSource(db, {
      id: 'xeno-canto',
      name: 'xeno-canto',
      url: 'https://xeno-canto.org/',
      license: 'Per recording (mostly CC BY-NC-SA)',
      attribution: 'Recordings from xeno-canto.org; recordist and license shown with each one.',
    });
    db.exec(`DELETE FROM media WHERE kind = 'audio'`);
    for (const [taxonId, v] of found) {
      insert.run(
        v.id,
        taxonId,
        v.role,
        v.fileUrl,
        v.recordist,
        v.license,
        v.licenseUrl,
        v.pageUrl,
        v.isNc ? 1 : 0,
        JSON.stringify(v.extra),
      );
    }
  });
  const withAny = new Set(found.map(([id]) => id)).size;
  const nc = found.filter(([, v]) => v.isNc).length;
  console.log(
    `  ${withAny}/${taxa.length} species; ${found.length} recordings (${nc} non-commercial)`,
  );
}
