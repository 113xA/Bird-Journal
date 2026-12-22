import { useSyncExternalStore } from 'react';

import type { RarityLevel } from '@/domain/rarity/score';
import type { Weather } from '@/domain/weather/weather';
import type { SkyPlay, SkyStats, SkyTest } from '@/shell/scene';

/** What the developer panel asks of the sky, the same on every platform. */
export interface DevBridge {
  play: (what: SkyPlay) => void;
  climb: (level: RarityLevel) => void;
  /** Null: the sky has not told yet. */
  stats: () => SkyStats | null;
}

export interface DevState {
  on: boolean;
  test: SkyTest;
  /** Null: the real weather. */
  weather: Weather | null;
}

const OFF: DevState = { on: false, test: { at: null, mode: null }, weather: null };
let state = OFF;
const listeners = new Set<() => void>();

function set(next: DevState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getDevMode = (): DevState => state;
export const useDevMode = (): DevState => useSyncExternalStore(subscribe, getDevMode, getDevMode);

/** Off: everything returns to real. */
export const setDevOn = (on: boolean): void => set(on ? { ...state, on } : OFF);
export const setDevTest = (part: Partial<SkyTest>): void =>
  set({ ...state, test: { ...state.test, ...part } });
export const setDevWeather = (weather: Weather | null): void => set({ ...state, weather });

const TAPS = 10;
const WITHIN_MS = 5000;

/** Counts quick taps: `toggle` on the tenth within a few seconds, and the count starts again. */
export function countTap(before: number[], now: number): { taps: number[]; toggle: boolean } {
  const taps = [...before.filter((at) => now - at < WITHIN_MS), now];
  const toggle = taps.length >= TAPS;
  return { taps: toggle ? [] : taps, toggle };
}
