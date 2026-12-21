import { countableSpecies, type Sighting, type TaxonLookup } from '../lifelist/lifelist';

export interface MappableSighting extends Sighting {
  lat: number | null;
  lon: number | null;
  countryId: string | null;
}

export interface MapFilter {
  /** Only this calendar year; null for all time. */
  year: number | null;
  /** Only this species (subspecies roll up); null for all. */
  speciesId: string | null;
  /** Only this country; null for the whole world. */
  countryId: string | null;
}

export interface SightingPoint {
  type: 'Feature';
  id: string;
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: { id: string; speciesId: string; lifer: boolean };
}

export interface SightingCollection {
  type: 'FeatureCollection';
  features: SightingPoint[];
}

/** [lon, lat] when the position is usable, else null. */
function position(s: MappableSighting): [number, number] | null {
  const { lat, lon } = s;
  if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return [lon, lat];
}

/**
 * Countable sightings with a position, as GeoJSON points for a clustered map source.
 * `liferIds` marks the sightings that first added their species to the life list.
 */
export function sightingPoints(
  sightings: MappableSighting[],
  lookup: TaxonLookup,
  filter: MapFilter,
  liferIds: ReadonlySet<string> = new Set(),
): SightingCollection {
  const features: SightingPoint[] = [];
  for (const s of sightings) {
    const coordinates = position(s);
    if (!coordinates) continue;
    if (filter.countryId != null && s.countryId !== filter.countryId) continue;
    if (filter.year != null && Number(s.observedAt.slice(0, 4)) !== filter.year) continue;
    const speciesId = countableSpecies(s, lookup);
    if (!speciesId) continue;
    if (filter.speciesId != null && speciesId !== filter.speciesId) continue;
    features.push({
      type: 'Feature',
      id: s.id,
      geometry: { type: 'Point', coordinates },
      properties: { id: s.id, speciesId, lifer: liferIds.has(s.id) },
    });
  }
  return { type: 'FeatureCollection', features };
}

/**
 * [west, south, east, north] around the points, or null when there are none. At least
 * `minSpan` degrees wide and tall, so one point does not zoom the map to street level.
 */
export function bounds(
  c: SightingCollection,
  minSpan = 0,
): [number, number, number, number] | null {
  if (c.features.length === 0) return null;
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const f of c.features) {
    const [lon, lat] = f.geometry.coordinates;
    w = Math.min(w, lon);
    e = Math.max(e, lon);
    s = Math.min(s, lat);
    n = Math.max(n, lat);
  }
  const padLon = Math.max(0, (minSpan - (e - w)) / 2);
  const padLat = Math.max(0, (minSpan - (n - s)) / 2);
  return [
    Math.max(-180, w - padLon),
    Math.max(-90, s - padLat),
    Math.min(180, e + padLon),
    Math.min(90, n + padLat),
  ];
}
