import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';

export type Geom = Polygon | MultiPolygon;
export interface CountryProps {
  ISO_A2_EH: string;
  ISO_A2: string;
  CONTINENT: string;
  NAME_FR: string | null;
  NAME_EN: string | null;
  NAME: string;
}
export interface Admin1Props {
  iso_a2: string;
  iso_3166_2: string;
  name: string | null;
  name_fr: string | null;
  name_en: string | null;
  region: string | null;
  region_cod: string | null;
}

/** ISO alpha-2 code, using Natural Earth's corrected column (France and Norway are -99 in ISO_A2). */
export function countryCode(p: Pick<CountryProps, 'ISO_A2_EH' | 'ISO_A2'>): string | null {
  for (const code of [p.ISO_A2_EH, p.ISO_A2]) if (/^[A-Z]{2}$/.test(code)) return code;
  return null;
}

export function countriesWithFullRegions(
  units: Pick<Admin1Props, 'iso_a2' | 'region' | 'region_cod'>[],
): Set<string> {
  const partial = new Set<string>();
  const seen = new Set<string>();
  for (const u of units) {
    seen.add(u.iso_a2);
    if (!u.region || !u.region_cod) partial.add(u.iso_a2);
  }
  return new Set([...seen].filter((c) => !partial.has(c)));
}

const parts = (g: Geom): Position[][][] => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const spread = (g: Geom) => {
  const xy = parts(g).flatMap((p) => p[0] ?? []);
  const size = (axis: 0 | 1) => {
    let [min, max] = [Infinity, -Infinity];
    for (const p of xy) [min, max] = [Math.min(min, p[axis] ?? min), Math.max(max, p[axis] ?? max)];
    return max - min;
  };
  return size(0) * size(1);
};

/**
 * One feature per country code. Natural Earth gives some codes twice: Australia with Ashmore and
 * Cartier Islands, Kazakhstan with Baikonur. The largest names the country, the outline has all.
 */
export function mergeCountries(
  features: readonly Feature<Geom, CountryProps>[],
): [code: string, feature: Feature<Geom, CountryProps>][] {
  const byCode = new Map<string, Feature<Geom, CountryProps>[]>();
  for (const f of features) {
    const code = countryCode(f.properties);
    if (code) byCode.set(code, [...(byCode.get(code) ?? []), f]);
  }
  return [...byCode].map(([code, same]) => {
    const [main, ...rest] = same.sort((a, b) => spread(b.geometry) - spread(a.geometry));
    if (!main) throw new Error(`No feature for ${code}`);
    if (rest.length === 0) return [code, main];
    const coordinates = [main, ...rest].flatMap((f) => parts(f.geometry));
    return [code, { ...main, geometry: { type: 'MultiPolygon', coordinates } }];
  });
}
