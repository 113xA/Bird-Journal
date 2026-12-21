import type { RarityLevel } from '@/domain/rarity/score';

/** A position on the screen, in CSS pixels. */
export interface Spot {
  x: number;
  y: number;
}

/** The birds that visit the windows, in the order the scene knows them. */
export const VISITORS = ['Erithacus rubecula', 'Cyanistes caeruleus', 'Turdus merula'] as const;

/**
 * The 3D sky behind the bird list. It is built on its own (`scene/`, `npm run scene:build`) and
 * loaded once the list is usable: the app only knows this interface.
 */
export interface SkyScene {
  /** Elements to pour in glass, by position: null leaves a window out. */
  setWindows(windows: (HTMLElement | null)[]): void;
  /** Where the sky is seen from. */
  setPlace(lat: number, lon: number): void;
  /** One bird in the flock for each species seen. */
  setFlock(count: number): void;
  /** Climb to a bird's place in the sky: its level, and how far through that level it is, 0–1. */
  climb(level: RarityLevel, part: number): void;
  /** A species was ticked there: the glass ripples and a bird joins the flock. */
  celebrate(at: Spot): void;
  /** Another list: the flock moves on. */
  depart(at: Spot): void;
  /** Lets go a pinch of seeds. */
  scatter(at: Spot): void;
  /** A visitor on a window was clicked. Null when it has just left. */
  greet(visitor: number): Spot | null;
  /** Catches the falling feather. */
  catchFeather(): void;
  /** Skips the opening. */
  skip(): void;
  /** Stops drawing while the page is not shown. */
  setPaused(paused: boolean): void;
  dispose(): void;
}

export interface SkyEvents {
  onOpened(): void;
  /** The sky turned dark or light: the text on the glass follows. */
  onTheme(dark: boolean): void;
  /** Where each visitor sits; null while it is not there. */
  onVisitors(at: (Spot | null)[]): void;
  /** Where the falling feather is; null when there is none. */
  onFeather(at: Spot | null): void;
}

export type CreateSky = (
  back: HTMLCanvasElement,
  front: HTMLCanvasElement,
  events: SkyEvents,
) => SkyScene;
