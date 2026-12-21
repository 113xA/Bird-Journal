/// <reference types="node" />
/**
 * Turns the Expo web export (`dist/`) into Vercel's Build Output API v3 layout
 * (`.vercel/output/`), so `vercel deploy --prebuilt` can upload it as is.
 *
 * Why not `vercel build`: on Windows it fails while installing its builders
 * (EPERM creating symlinks), and there is nothing for it to build anyway:
 * `public/data/` comes from the pipeline and is not in git.
 *
 * Run from the repo root: `npm run deploy:web`.
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const dist = join(root, 'dist');
const out = join(root, '.vercel', 'output');

type Route =
  | { handle: 'filesystem' | 'hit' }
  | {
      src: string;
      dest?: string;
      headers?: Record<string, string>;
      continue?: boolean;
      important?: boolean;
      status?: number;
    };

const routes: Route[] = [
  // The web SQLite engine needs a cross-origin isolated page. public/sw.js adds the
  // same headers (and require-corp for WebKit) once it controls the page.
  {
    src: '/(.*)',
    headers: {
      'Cross-Origin-Embedder-Policy': 'credentialless',
      'Cross-Origin-Opener-Policy': 'same-origin',
    },
    continue: true,
  },
  { src: '/sw\\.js', headers: { 'Cache-Control': 'no-cache' }, continue: true },
  // xeno-canto sends no CORS headers: proxy it same-origin for Safari.
  { src: '/xc/(.*)', dest: 'https://xeno-canto.org/$1' },
  { handle: 'filesystem' },
  // A missing data or bundle file must stay a 404, never the app's HTML.
  { src: '/(data|_expo|assets|xc|maplibre|maps|scene)/.*', status: 404 },
  // Single-page app: every other path is a client-side route.
  { src: '/(.*)', dest: '/index.html' },
  // Only for files that exist (a 404 must not be cached for a year).
  { handle: 'hit' },
  // Pipeline files and offline map builds are versioned by path: they never change in place.
  {
    src: '/(data|maps/\\d+)/(.*)',
    headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
    continue: true,
    important: true,
  },
];

if (!existsSync(join(dist, 'index.html'))) {
  throw new Error('dist/index.html is missing: run `npx expo export -p web` first.');
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(dist, join(out, 'static'), { recursive: true });
writeFileSync(join(out, 'config.json'), JSON.stringify({ version: 3, routes }, null, 2) + '\n');
console.log(`Wrote ${out}`);
