import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

import readXlsxFile from 'read-excel-file/node';

import { normalizeName } from '../../../src/domain/search/normalize.ts';
import { matchIocNames, parseAviList } from '../lib/avilist.ts';
import { inTransaction, PIPELINE_ROOT, setMeta, upsertSource } from '../lib/db.ts';
import { type Cell, parseIocMultilingual } from '../lib/ioc.ts';

const AVILIST_FILE = join(PIPELINE_ROOT, 'manual', 'AviList-v2026-20Oct2026-extended-version.xlsx');
const IOC_FILE = join(PIPELINE_ROOT, 'manual', 'Multiling IOC 15.2.xlsx');

async function firstSheet(file: string): Promise<Cell[][]> {
  const sheets = (await readXlsxFile(file)) as unknown as { data: Cell[][] }[];
  const rows = sheets[0]?.data;
  if (!rows) throw new Error(`No sheet in ${file}`);
  return rows;
}

/** Backbone: AviList v2026. French names: IOC 15.2 multilingual (see DECISIONS.md). */
export async function runTaxonomy(db: DatabaseSync): Promise<void> {
  const taxa = parseAviList(await firstSheet(AVILIST_FILE));
  const ioc = parseIocMultilingual(await firstSheet(IOC_FILE));
  const species = taxa.filter((t) => t.rank === 'species');
  const fr = matchIocNames(species, ioc.taxa);

  const insertTaxon = db.prepare(
    `INSERT INTO taxon (id, rank, parent_id, sci, name_fr, name_en, order_sci, family_sci,
       family_en, sort_order, iucn) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertAlias = db.prepare(
    `INSERT OR IGNORE INTO taxon_alias (taxon_id, scheme, value) VALUES (?, ?, ?)`,
  );
  const insertTerm = db.prepare(
    `INSERT INTO search_term (taxon_id, lang, term_norm, weight) VALUES (?, ?, ?, ?)`,
  );
  const insertSection = db.prepare(
    `INSERT INTO profile_section (taxon_id, section, lang, text, source_id, source_url)
     VALUES (?, 'range', 'en', ?, 'avilist', ?)`,
  );

  inTransaction(db, () => {
    upsertSource(db, {
      id: 'avilist',
      name: 'AviList: The Global Avian Checklist, v2026',
      url: 'https://doi.org/10.2173/avilist.v2026',
      license: 'CC BY 4.0',
      attribution: 'AviList Core Team. 2026. AviList: The Global Avian Checklist, v2026.',
    });
    upsertSource(db, {
      id: 'ioc',
      name: `IOC World Bird List v${ioc.version} (French names)`,
      url: 'https://www.worldbirdnames.org/',
      license: 'CC BY 3.0',
      attribution: `Gill F, D Donsker & P Rasmussen (Eds). IOC World Bird List (v${ioc.version}).`,
    });
    // The taxon list is rebuilt from scratch, with every row that depends on it: run the later
    // stages after this one.
    db.exec(`DELETE FROM taxon; DELETE FROM taxon_alias; DELETE FROM trait; DELETE FROM media;
             DELETE FROM thumb; DELETE FROM profile_section; DELETE FROM region_species;
             DELETE FROM presence_month; DELETE FROM range_cell; DELETE FROM search_term;
             DELETE FROM taxon_alias WHERE scheme IN ('ioc', 'avilist', 'avibase');`);
    for (const t of taxa) {
      const nameFr = fr.get(t.id)?.nameFr ?? null;
      insertTaxon.run(
        t.id,
        t.rank,
        t.parentId,
        t.sci,
        nameFr,
        t.nameEn,
        t.orderSci,
        t.familySci,
        t.familyEn,
        t.sortOrder,
        t.iucn,
      );
      insertTerm.run(t.id, 'la', normalizeName(t.sci), t.rank === 'species' ? 1 : 0.5);
      if (t.rank !== 'species') continue;
      const iocSci = fr.get(t.id)?.iocSci;
      if (iocSci) insertAlias.run(t.id, 'ioc', iocSci);
      if (t.avibaseId) insertAlias.run(t.id, 'avibase', t.avibaseId);
      if (t.ebirdCode) insertAlias.run(t.id, 'ebird_code', t.ebirdCode);
      if (nameFr) insertTerm.run(t.id, 'fr', normalizeName(nameFr), 1);
      if (t.nameEn) insertTerm.run(t.id, 'en', normalizeName(t.nameEn), 1);
      for (const alt of t.altNamesEn) insertTerm.run(t.id, 'en', normalizeName(alt), 0.8);
      if (iocSci && iocSci !== t.sci) insertTerm.run(t.id, 'la', normalizeName(iocSci), 0.8);
      if (t.range) {
        insertSection.run(t.id, t.range, `https://www.avilist.org/checklist/v2026/`);
      }
    }
    setMeta(db, 'taxonomy', 'AviList v2026');
  });
  const noFr = species.filter((t) => !fr.get(t.id)?.nameFr).length;
  console.log(
    `  ${species.length} species, ${taxa.length - species.length} subspecies; ${noFr} without French name`,
  );
}
