import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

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

/** Last known position at once, then a fresh fix. Works offline (GPS only). */
export function useCurrentLocation(): LocationState {
  const [state, setState] = useState<LocationState>({ status: 'locating', fix: null });
  useEffect(() => {
    let live = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!live) return;
      if (status !== 'granted') return setState({ status: 'denied' });
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      if (live && last) setState({ status: 'locating', fix: toFix(last) });
      const fresh = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }).catch(() => null);
      if (!live) return;
      if (fresh) setState({ status: 'ready', fix: toFix(fresh) });
      else setState(last ? { status: 'ready', fix: toFix(last) } : { status: 'unavailable' });
    })().catch(() => live && setState({ status: 'unavailable' }));
    return () => {
      live = false;
    };
  }, []);
  return state;
}

export const fixOf = (s: LocationState): Fix | null =>
  s.status === 'ready' || s.status === 'locating' ? s.fix : null;
