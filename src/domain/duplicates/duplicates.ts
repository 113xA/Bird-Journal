import { distanceM } from '../geo/geo';
import { isDated } from '../lifelist/lifelist';

export interface DuplicateCandidate {
  speciesId: string | null;
  observedAt: string; // ISO 8601; the local date is its first 10 characters
  lat: number | null;
  lon: number | null;
  origin: string;
  externalId: string | null;
}

const NEAR_M = 1000;

/**
 * Same origin: the external ids decide when both exist. Otherwise, same species on the same day within 1 km.
 * Without coordinates on either side, same species and day is enough.
 */
export function isDuplicate(a: DuplicateCandidate, b: DuplicateCandidate): boolean {
  if (a.externalId && b.externalId && a.origin === b.origin) return a.externalId === b.externalId;
  if (!a.speciesId || a.speciesId !== b.speciesId) return false;
  if (!isDated(a) || !isDated(b)) return false; // an unknown date is not the same day
  if (a.observedAt.slice(0, 10) !== b.observedAt.slice(0, 10)) return false;
  if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) return true;
  return distanceM({ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon }) <= NEAR_M;
}
