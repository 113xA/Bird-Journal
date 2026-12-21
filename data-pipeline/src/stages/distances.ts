import type { MultiPolygon, Polygon } from 'geojson';
import type { DatabaseSync } from 'node:sqlite';

import { inTransaction } from '../lib/db.ts';
import { distanceKm, outline } from '../lib/homes.ts';

/** Farther parts belong to the country on the map only: French Guiana is not in France's records. */
const DETACHED_KM = 2000;

/** Shortest distance between every two countries, stored and returned. Neighbors are at 0 km. */
export function storeDistances(
  db: DatabaseSync,
  countries: string[],
): Map<string, Map<string, number>> {
  const geom = db.prepare(`SELECT geojson FROM region_geom WHERE region_id = ?`);
  const outlines = countries.map((id) => {
    const row = geom.get(id) as { geojson: string } | undefined;
    if (!row) return [];
    const shape = JSON.parse(row.geojson) as Polygon | MultiPolygon;
    const parts = (shape.type === 'Polygon' ? [shape.coordinates] : shape.coordinates)
      .map((rings) => outline(rings.slice(0, 1)))
      .sort((a, b) => b.length - a.length);
    const main = parts[0] ?? [];
    return parts.filter((p) => distanceKm(p, main) <= DETACHED_KM).flat();
  });

  const all = new Map(countries.map((c) => [c, new Map<string, number>([[c, 0]])]));
  outlines.forEach((a, i) => {
    for (let j = i + 1; j < outlines.length; j++) {
      const b = outlines[j]!;
      if (a.length === 0 || b.length === 0) continue;
      const km = distanceKm(a, b);
      all.get(countries[i]!)!.set(countries[j]!, km);
      all.get(countries[j]!)!.set(countries[i]!, km);
    }
  });

  const insert = db.prepare(`INSERT INTO region_distance (from_id, to_id, km) VALUES (?, ?, ?)`);
  inTransaction(db, () => {
    db.exec(`DELETE FROM region_distance`);
    for (const [from, row] of all) for (const [to, km] of row) insert.run(from, to, km);
  });
  return all;
}
