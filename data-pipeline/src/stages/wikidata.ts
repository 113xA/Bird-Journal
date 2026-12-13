import type { DatabaseSync } from 'node:sqlite';

import { inTransaction, upsertSource } from '../lib/db.ts';
import { cachedJson } from '../lib/http.ts';
import { buildTaxaQuery, parseTaxaBindings, type WikidataTaxon } from '../lib/wikidata.ts';

const ENDPOINT = 'https://query.wikidata.org/sparql?format=json&query=';
const BATCH = 200;

/** IUCN status (P141), Commons image (P18), eBird and xeno-canto ids, Wikipedia titles. */
export async function runWikidata(db: DatabaseSync): Promise<void> {
  const taxa = db.prepare("SELECT id, sci FROM taxon WHERE rank = 'species'").all() as {
    id: string;
    sci: string;
  }[];
  const found = new Map<string, WikidataTaxon>();
  const query = async (names: string[]): Promise<void> => {
    const url = ENDPOINT + encodeURIComponent(buildTaxaQuery(names));
    let json: { results: { bindings: [] } };
    try {
      json = await cachedJson(url, {
        headers: { Accept: 'application/sparql-results+json' },
        delayMs: 1000,
      });
    } catch (error) {
      // Some long requests get HTTP 431; split the batch instead.
      if (!(error instanceof Error && / 431\b/.test(error.message)) || names.length < 2)
        throw error;
      const half = Math.ceil(names.length / 2);
      await query(names.slice(0, half));
      await query(names.slice(half));
      return;
    }
    for (const [sci, t] of parseTaxaBindings(json.results.bindings)) found.set(sci, t);
  };
  for (let i = 0; i < taxa.length; i += BATCH) {
    await query(taxa.slice(i, i + BATCH).map((t) => t.sci));
    process.stdout.write(`\r  ${Math.min(i + BATCH, taxa.length)} / ${taxa.length}`);
  }
  process.stdout.write('\n');

  const setIucn = db.prepare('UPDATE taxon SET iucn = COALESCE(iucn, ?) WHERE id = ?');
  const alias = db.prepare(
    'INSERT OR REPLACE INTO taxon_alias (taxon_id, scheme, value) VALUES (?, ?, ?)',
  );
  const ebirdGap = db.prepare(
    `INSERT INTO taxon_alias (taxon_id, scheme, value) SELECT ?1, 'ebird_code', ?2
     WHERE NOT EXISTS (SELECT 1 FROM taxon_alias WHERE taxon_id = ?1 AND scheme = 'ebird_code')`,
  );
  inTransaction(db, () => {
    upsertSource(db, {
      id: 'wikidata',
      name: 'Wikidata',
      url: 'https://www.wikidata.org/',
      license: 'CC0 1.0',
      attribution: 'Data from Wikidata (CC0).',
    });
    db.exec(
      `DELETE FROM taxon_alias WHERE scheme IN ('wikidata','xeno_canto','frwiki','enwiki','commons_p18','gbif')`,
    );
    for (const { id, sci } of taxa) {
      const t = found.get(sci);
      if (!t) continue;
      setIucn.run(t.iucn, id);
      alias.run(id, 'wikidata', t.qid);
      if (t.ebird) ebirdGap.run(id, t.ebird); // AviList codes win
      if (t.xenoCanto) alias.run(id, 'xeno_canto', t.xenoCanto);
      if (t.frwiki) alias.run(id, 'frwiki', t.frwiki);
      if (t.enwiki) alias.run(id, 'enwiki', t.enwiki);
      if (t.image) alias.run(id, 'commons_p18', t.image);
      if (t.gbif) alias.run(id, 'gbif', t.gbif);
    }
  });
  const count = (f: (t: WikidataTaxon) => unknown) => [...found.values()].filter(f).length;
  console.log(
    `  matched ${found.size}/${taxa.length}; iucn ${count((t) => t.iucn)}, image ${count((t) => t.image)}, ` +
      `frwiki ${count((t) => t.frwiki)}, ebird ${count((t) => t.ebird)}, gbif ${count((t) => t.gbif)}`,
  );
}
