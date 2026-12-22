import { FAIR } from '@/domain/weather/weather';

import { countTap, getDevMode, setDevOn, setDevTest, setDevWeather } from './devMode';

const tap = (times: number[]) =>
  times.reduce((was, now) => countTap(was.taps, now), { taps: [] as number[], toggle: false });

test('the tenth quick tap toggles, slow ones do not', () => {
  const quick = Array.from({ length: 10 }, (_, i) => i * 200);
  expect(tap(quick.slice(0, 9)).toggle).toBe(false);
  expect(tap(quick)).toEqual({ taps: [], toggle: true });
  expect(tap(quick.map((at) => at * 5)).toggle).toBe(false);
});

test('switching off clears the overrides', () => {
  setDevOn(true);
  setDevTest({ at: 0, mode: 'live' });
  setDevWeather(FAIR);
  setDevOn(false);
  expect(getDevMode()).toEqual({ on: false, test: { at: null, mode: null }, weather: null });
});
