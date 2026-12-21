import { distanceM } from '../geo/geo';

export interface SitePlace {
  id: string;
  name: string;
  lat: number;
  lon: number;
  radiusM: number;
}

/** The nearest site whose radius covers the position, or null. */
export function siteAt<T extends SitePlace>(
  sites: readonly T[],
  pos: { lat: number; lon: number },
): T | null {
  let best: { site: T; d: number } | null = null;
  for (const site of sites) {
    const d = distanceM(site, pos);
    if (d <= site.radiusM && (!best || d < best.d)) best = { site, d };
  }
  return best?.site ?? null;
}
