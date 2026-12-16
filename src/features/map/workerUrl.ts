import { version } from 'maplibre-gl/package.json';

/** Where scripts/copy-map-worker.ts puts the maplibre-gl web worker. */
export const MAP_WORKER_URL = `/maplibre/${version}/maplibre-gl-worker.mjs`;
