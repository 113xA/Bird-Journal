/// <reference types="node" />
/**
 * maplibre-gl loads its web worker from a file next to its own module, which Metro does not
 * serve. Copy the worker into public/ under the package version, so it matches the bundled
 * library and a new version gets a new URL past the service worker cache. Runs on postinstall.
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const pkg = join(root, 'node_modules', 'maplibre-gl');
const { version } = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')) as {
  version: string;
};
const outDir = join(root, 'public', 'maplibre');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, version), { recursive: true });
copyFileSync(
  join(pkg, 'dist', 'maplibre-gl-worker.mjs'),
  join(outDir, version, 'maplibre-gl-worker.mjs'),
);
console.log(`maplibre-gl worker ${version} copied to public/maplibre/`);
