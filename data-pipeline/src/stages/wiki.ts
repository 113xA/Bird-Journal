import type { DatabaseSync } from 'node:sqlite';

import { inTransaction, upsertSource } from '../lib/db.ts';
import { cachedJson } from '../lib/http.ts';
import { type Lang, splitSections } from '../lib/wiki.ts';

interface ExtractResponse {
  query?: { pages: { title: string; extract?: string; revisions?: { revid: number }[] }[] };
}

/** Profile sections from French and English Wikipedia, for every species that has an article. */
export async function runWiki(db: DatabaseSync): Promise<void> {
  const rows = db
    .prepare(
      `SELECT t.id, a.scheme lang, a.value title FROM taxon t
       JOIN taxon_alias a ON a.taxon_id = t.id AND a.scheme IN ('frwiki', 'enwiki')
       -- Western Palearctic first, so an interrupted run has cached what matters most.
       ORDER BY t.profile_level IS NULL, t.sort_order`,
    )
    .all() as { id: string; lang: 'frwiki' | 'enwiki'; title: string }[];

  const insert = db.prepare(
    `INSERT OR REPLACE INTO profile_section (taxon_id, section, lang, text, source_id, source_url)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const sections: [string, string, Lang, string, string, string][] = [];
  for (const [i, r] of rows.entries()) {
    const lang: Lang = r.lang === 'frwiki' ? 'fr' : 'en';
    const host = `https://${lang}.wikipedia.org`;
    const res = await cachedJson<ExtractResponse>(
      `${host}/w/api.php?action=query&format=json&formatversion=2&prop=extracts|revisions` +
        `&rvprop=ids&explaintext=1&exsectionformat=wiki&redirects=1&titles=${encodeURIComponent(r.title)}`,
      { delayMs: 250 },
    );
    const page = res.query?.pages[0];
    if (page?.extract) {
      const permalink = `${host}/w/index.php?title=${encodeURIComponent(page.title)}&oldid=${page.revisions?.[0]?.revid ?? ''}`;
      for (const [section, text] of Object.entries(splitSections(page.extract, lang))) {
        sections.push([r.id, section, lang, text, `wikipedia-${lang}`, permalink]);
      }
    }
    if (i % 50 === 0) process.stdout.write(`\r  ${i + 1} / ${rows.length} articles`);
  }
  process.stdout.write('\n');

  inTransaction(db, () => {
    for (const lang of ['fr', 'en'] as const) {
      upsertSource(db, {
        id: `wikipedia-${lang}`,
        name: `Wikipedia (${lang})`,
        url: `https://${lang}.wikipedia.org/`,
        license: 'CC BY-SA 4.0',
        attribution: `Excerpts from ${lang}.wikipedia.org articles, CC BY-SA 4.0; may be shortened. Each section links to the article version used.`,
      });
    }
    db.exec("DELETE FROM profile_section WHERE source_id LIKE 'wikipedia-%'");
    for (const s of sections) insert.run(...s);
  });
  const bySection = db
    .prepare(`SELECT section, lang, count(*) n FROM profile_section GROUP BY 1, 2 ORDER BY 1, 2`)
    .all() as { section: string; lang: string; n: number }[];
  console.log(`  ${bySection.map((r) => `${r.section}/${r.lang} ${r.n}`).join(', ')}`);
}
