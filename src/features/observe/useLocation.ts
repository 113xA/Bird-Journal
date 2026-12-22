import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

export type Fix = { lat: number; lon: number; accuracyM: number | null };
export type LocationState =
  | { status: 'locating'; fix: Fix | null }
  | { status: 'ready'; fix: Fix }
  | { status: 'denied' }
  | { status: 'unavailable' };

const toFix = (p: Location.LocationObject): Fix => ({
  lat: p.coords.latitude,
  lon: p.coords.longitude,
  accuracyM: p.coords.accuracy ?? null,
});

/** A last-known fix older or less precise than this could be from another place. */
const LAST_KNOWN = { maxAge: 5 * 60_000, requiredAccuracy: 1000 };
/** Give up on a fresh fix after this long (indoors, no sky view). */
const FIX_TIMEOUT_MS = 20_000;

/**
 * Last known position at once, then a fresh fix. Works offline (GPS only). Asked again when the app
 * comes back after a while: it stays open for days, and the next bird may be in another country.
 */
export function useCurrentLocation(): LocationState {
  const [state, setState] = useState<LocationState>({ status: 'locating', fix: null });
  const [visit, setVisit] = useState(0);
  useEffect(() => {
    let leftAt = Date.now();
    const app = AppState.addEventListener('change', (now) => {
      if (now !== 'active') leftAt = Date.now();
      else if (Date.now() - leftAt > LAST_KNOWN.maxAge) {
        setState({ status: 'locating', fix: null });
        setVisit((v) => v + 1);
      }
    });
    return () => app.remove();
  }, []);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!live) return;
      if (status !== 'granted') return setState({ status: 'denied' });
      const last = await Location.getLastKnownPositionAsync(LAST_KNOWN).catch(() => null);
      if (live && last) setState({ status: 'locating', fix: toFix(last) });
      const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), FIX_TIMEOUT_MS);
      });
      const fresh = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        timeout,
      ]).catch(() => null);
      clearTimeout(timer);
      if (!live) return;
      if (fresh) setState({ status: 'ready', fix: toFix(fresh) });
      else setState(last ? { status: 'ready', fix: toFix(last) } : { status: 'unavailable' });
    })().catch(() => live && setState({ status: 'unavailable' }));
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [visit]);
  return state;
}

export const fixOf = (s: LocationState): Fix | null =>
  s.status === 'ready' || s.status === 'locating' ? s.fix : null;
