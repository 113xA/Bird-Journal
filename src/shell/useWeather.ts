import { useEffect, useState } from 'react';

import { FAIR, type Weather, weatherOf } from '@/domain/weather/weather';

import { fetchWeather } from './fetchWeather';

const EVERY_MS = 15 * 60_000;

/**
 * The weather outside while `active`. Only a position rounded to 0.1 degree (about 10 km) leaves
 * the phone. Without a position or a connection: the last weather, first a fair day.
 */
export function useWeather(fix: { lat: number; lon: number } | null, active: boolean): Weather {
  const place = fix ? `${fix.lat.toFixed(1)},${fix.lon.toFixed(1)}` : null;
  const [weather, setWeather] = useState(FAIR);
  useEffect(() => {
    if (!place || !active) return;
    let live = true;
    const look = () =>
      void fetchWeather(place).then(
        (now) => live && setWeather(weatherOf(now)),
        () => undefined, // offline: what is shown stays
      );
    look();
    const timer = setInterval(look, EVERY_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [place, active]);
  return weather;
}
