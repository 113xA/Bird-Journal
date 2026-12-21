import { openReferenceDb, setMeta } from './lib/db.ts';
import { runMedia } from './stages/media.ts';
import { runPhotos } from './stages/photos.ts';
import { runRegions } from './stages/regions.ts';
import { runTaxonomy } from './stages/taxonomy.ts';
import { runTraits } from './stages/traits.ts';
import { runBuild } from './stages/build.ts';
import { runGbif } from './stages/gbif.ts';
import { runVoice } from './stages/voice.ts';
import { runWiki } from './stages/wiki.ts';
import { runWikidata } from './stages/wikidata.ts';

type Stage = (db: ReturnType<typeof openReferenceDb>) => Promise<void>;

const STAGES: Record<string, Stage> = {
  taxonomy: runTaxonomy,
  regions: runRegions,
  wikidata: runWikidata,
  gbif: runGbif,
  traits: runTraits,
  wiki: runWiki,
  media: runMedia,
  photos: runPhotos,
  voice: runVoice,
  build: runBuild,
};

async function main(): Promise<void> {
  const requested = process.argv.slice(2);
  const names =
    requested.length === 0 || requested.includes('all') ? Object.keys(STAGES) : requested;
  const unknown = names.filter((n) => !STAGES[n]);
  if (unknown.length > 0) {
    throw new Error(
      `Unknown stage(s): ${unknown.join(', ')}. Known: ${Object.keys(STAGES).join(', ')}`,
    );
  }

  const db = openReferenceDb();
  try {
    for (const name of names) {
      const started = Date.now();
      console.log(`▶ ${name}`);
      await STAGES[name]!(db);
      console.log(`✔ ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
    }
    setMeta(db, 'built_at', new Date().toISOString());
  } finally {
    db.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
