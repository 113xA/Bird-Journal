import { useEffect, useState } from 'react';

import { type Conditions, FAIR, type Weather, weatherOf } from '@/domain/weather/weather';

import { fetchWeather } from './fetchWeather';

const KEY = 'bj-weather';
const FRESH_MS = 15 * 60_000;
/** Older than this, a fair day is a better guess. */
const STALE_MS = 3 * 3_600_000;

interface Kept {
  place: string;
  at: number;
  now: Conditions;
}

function kept(): Kept | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null;
  } catch {
    return null;
  }
}

async function lookOutside(place: string): Promise<Conditions> {
  const now = await fetchWeather(place);
  try {
    localStorage.setItem(KEY, JSON.stringify({ place, at: Date.now(), now } satisfies Kept));
  } catch {
    // No room: it is asked again next time.
  }
  return now;
}

/**
 * The weather outside while `active`, kept up to date. Only a position rounded to 0.1 degree
 * (about 10 km) leaves the device. Without a position or a connection: the last weather, then a fair day.
 */
export function useWeather(fix: { lat: number; lon: number } | null, active: boolean): Weather {
  const place = fix ? `${fix.lat.toFixed(1)},${fix.lon.toFixed(1)}` : null;
  const [weather, setWeather] = useState(() => {
    const last = kept();
    return last && Date.now() - last.at < STALE_MS ? weatherOf(last.now) : FAIR;
  });
  useEffect(() => {
    if (!place || !active) return;
    let live = true;
    const look = () => {
      const last = kept();
      if (document.hidden || (last?.place === place && Date.now() - last.at < FRESH_MS)) return;
      lookOutside(place).then(
        (now) => live && setWeather(weatherOf(now)),
        () => undefined, // offline: what is shown stays
      );
    };
    look();
    const timer = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [place, active]);
  return weather;
}
