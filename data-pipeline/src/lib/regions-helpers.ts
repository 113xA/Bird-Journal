import type { MultiPolygon, Polygon } from 'geojson';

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
