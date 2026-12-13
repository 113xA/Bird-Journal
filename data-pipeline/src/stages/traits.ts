import type { DatabaseSync } from 'node:sqlite';

import { unzipSync } from 'fflate';
import readXlsxFile from 'read-excel-file/node';

import { inTransaction, upsertSource } from '../lib/db.ts';
import { cachedFetch } from '../lib/http.ts';
import type { Cell } from '../lib/ioc.ts';
import { parseAmniote, parseAvonet, parseCsv, type Trait } from '../lib/traits.ts';

const AMNIOTE_URL = 'https://ndownloader.figshare.com/files/8067269';
const AVONET_URL = 'https://ndownloader.figshare.com/files/34480856';

/** Life-history and ecology traits. AVONET wins for mass; Amniote fills the rest. */
export async function runTraits(db: DatabaseSync): Promise<void> {
  const zip = unzipSync(await cachedFetch(AMNIOTE_URL));
  const csvName = Object.keys(zip).find((n) => n.endsWith('Amniote_Database_Aug_2015.csv'));
  if (!csvName) throw new Error('Amniote CSV not found in archive');
  const amniote = parseAmniote(parseCsv(new TextDecoder('latin1').decode(zip[csvName])));

  const sheets = (await readXlsxFile(await cachedFetch(AVONET_URL))) as unknown as {
    sheet: string;
    data: Cell[][];
  }[];
  const sheet = (re: RegExp) => parseAvonet(sheets.find((s) => re.test(s.sheet))?.data ?? []);
  const avonetSheets = [sheet(/BirdLife/i), sheet(/eBird/i)];

  const taxa = db.prepare("SELECT id, sci FROM taxon WHERE rank = 'species'").all() as {
    id: string;
    sci: string;
  }[];
  const insert = db.prepare(
    `INSERT OR REPLACE INTO trait (taxon_id, key, min, max, unit, value_text, source_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  let withAny = 0;
  inTransaction(db, () => {
    upsertSource(db, {
      id: 'amniote',
      name: 'Amniote life-history database',
      url: 'https://doi.org/10.1890/15-0846R.1',
      license: 'CC0 1.0',
      attribution:
        'Myhrvold NP et al. (2015) An amniote life-history database to perform comparative analyses with birds, mammals, and reptiles. Ecology 96: 3109.',
    });
    upsertSource(db, {
      id: 'avonet',
      name: 'AVONET',
      url: 'https://doi.org/10.1111/ele.13898',
      license: 'CC BY 4.0',
      attribution:
        'Tobias JA et al. (2022) AVONET: morphological, ecological and geographical data for all birds. Ecology Letters 25: 581–597.',
    });
    db.exec('DELETE FROM trait');
    for (const { id, sci } of taxa) {
      const seen = new Set<string>();
      const put = (t: Trait, source: string) => {
        if (seen.has(t.key)) return;
        seen.add(t.key);
        insert.run(
          id,
          t.key,
          t.value ?? null,
          t.value ?? null,
          t.unit ?? null,
          t.text ?? null,
          source,
        );
      };
      const avonet = avonetSheets
        .map((s) => s.get(sci))
        .find((t) => t !== undefined && t.length > 0);
      avonet?.forEach((t) => put(t, 'avonet'));
      amniote.get(sci)?.forEach((t) => put(t, 'amniote'));
      if (seen.size > 0) withAny++;
    }
  });
  console.log(`  traits for ${withAny} / ${taxa.length} species`);
}
