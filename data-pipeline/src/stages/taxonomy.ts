import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

import readXlsxFile from 'read-excel-file/node';

import { normalizeName } from '../../../src/domain/search/normalize.ts';
import { inTransaction, PIPELINE_ROOT, setMeta, upsertSource } from '../lib/db.ts';
import { type Cell, parseIocMultilingual } from '../lib/ioc.ts';

const IOC_FILE = join(PIPELINE_ROOT, 'manual', 'Multiling IOC 15.2.xlsx');

/**
 * Taxonomy from the IOC 15.2 multilingual list (final IOC release; includes French names).
 * AviList v2026 becomes the backbone once its file is in data-pipeline/manual (see DECISIONS.md).
 */
export async function runTaxonomy(db: DatabaseSync): Promise<void> {
  const sheets = (await readXlsxFile(IOC_FILE)) as unknown as { data: Cell[][] }[];
  const rows = sheets[0]?.data;
  if (!rows) throw new Error(`No sheet in ${IOC_FILE}`);
  const { version, taxa } = parseIocMultilingual(rows);

  const insertTaxon = db.prepare(
    `INSERT OR REPLACE INTO taxon (id, rank, parent_id, sci, name_fr, name_en, order_sci, family_sci, sort_order)
     VALUES (?, 'species', NULL, ?, ?, ?, ?, ?, ?)`,
  );
  const insertAlias = db.prepare(
    `INSERT OR IGNORE INTO taxon_alias (taxon_id, scheme, value) VALUES (?, 'ioc', ?)`,
  );
  const insertTerm = db.prepare(
    `INSERT INTO search_term (taxon_id, lang, term_norm, weight) VALUES (?, ?, ?, ?)`,
  );

  inTransaction(db, () => {
    upsertSource(db, {
      id: 'ioc',
      name: `IOC World Bird List v${version}`,
      url: 'https://www.worldbirdnames.org/',
      license: 'CC BY 3.0',
      attribution: `Gill F, D Donsker & P Rasmussen (Eds). 2026. IOC World Bird List (v${version}).`,
    });
    db.exec(`DELETE FROM search_term; DELETE FROM taxon_alias WHERE scheme = 'ioc';`);
    for (const t of taxa) {
      insertTaxon.run(t.id, t.sci, t.nameFr, t.nameEn, t.orderSci, t.familySci, t.sortOrder);
      insertAlias.run(t.id, t.sci);
      insertTerm.run(t.id, 'la', normalizeName(t.sci), 1);
      if (t.nameFr) insertTerm.run(t.id, 'fr', normalizeName(t.nameFr), 1);
      if (t.nameEn) insertTerm.run(t.id, 'en', normalizeName(t.nameEn), 1);
    }
    setMeta(db, 'taxonomy', `IOC ${version}`);
  });
  console.log(
    `  ${taxa.length} species, ${taxa.filter((t) => !t.nameFr).length} without French name`,
  );
}
