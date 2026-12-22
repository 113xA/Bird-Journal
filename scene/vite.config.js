import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'vite';

const root = import.meta.dirname;
const out = join(root, '..', 'public', 'scene');
const library = join(root, 'node_modules', '@takram');

/** Data the sky and the clouds are drawn from (MIT, takram-design-engineering/three-geospatial). */
const ASSETS = {
  'three-clouds': ['local_weather.png', 'turbulence.png', 'shape_detail.bin'],
  'three-atmosphere': ['stars.bin'],
};

export default defineConfig({
  root,
  publicDir: false,
  resolve: { alias: { '@': join(root, '..', 'src') } },
  build: {
    outDir: out,
    emptyOutDir: true,
    target: 'es2022',
    lib: { entry: join(root, 'src', 'main.ts'), formats: ['es'], fileName: () => 'scene.js' },
  },
  plugins: [
    {
      name: 'sky-assets',
      closeBundle() {
        mkdirSync(join(out, 'sky'), { recursive: true });
        cpSync(join(root, 'app.html'), join(out, 'app.html'));
        for (const [pack, files] of Object.entries(ASSETS))
          for (const f of files) cpSync(join(library, pack, 'assets', f), join(out, 'sky', f));
        const shape = readFileSync(join(library, 'three-clouds', 'assets', 'shape.bin'));
        writeFileSync(join(out, 'sky', 'shape.z'), gzipSync(shape, { level: 9 }));
      },
    },
  ],
});
