import type { RarityLevel } from '@/domain/rarity/score';
import type { Weather } from '@/domain/weather/weather';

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
  /**
   * Elements to pour in glass, the small window first: null where the page has none. The glass of
   * each flows there from where it was.
   */
  setWindows(windows: (HTMLElement | null)[]): void;
  /** Where the sky is seen from. */
  setPlace(lat: number, lon: number): void;
  /** What falls and blows there now. The first call shows at once, later ones over some seconds. */
  setWeather(weather: Weather): void;
  /** One bird in the flock for each species seen. */
  setFlock(count: number): void;
  /** Whether birds may lose a feather. */
  setFeathers(on: boolean): void;
  /** The windows make way for the view, or come back. */
  setPeek(on: boolean): void;
  /** The sounds of the air and of what is done. Off until asked for. */
  setSound(on: boolean): void;
  /** A short sound for something that was done. */
  effect(effect: SkyEffect): void;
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
  /** For the developer panel: another time, or another way to draw. Null: as it really is. */
  setTest(test: SkyTest | null): void;
  /** For the developer panel: one of these now. */
  play(what: SkyPlay): void;
  /** For the developer panel: what the last second was like. */
  stats(): SkyStats;
  /** Skips the opening. */
  skip(): void;
  /** The sky without windows as a JPEG data URL; null while the view is on its way or up high. */
  snapshot(): Promise<string | null>;
  /** Stops drawing while the page is not shown. */
  setPaused(paused: boolean): void;
  dispose(): void;
}

export interface SkyTest {
  /** Milliseconds since 1970. Null: now. */
  at: number | null;
  /** Drawn whole for every frame, or as a picture on which things move. Null: what suits the device. */
  mode: SkyMode | null;
}
/** What was done: see `scene/src/effects.ts` for how each sounds. */
export type SkyEffect =
  | 'tap'
  | 'type'
  | 'on'
  | 'off'
  | 'page'
  | 'open'
  | 'close'
  | 'add'
  | 'remove'
  | 'undo'
  | 'done'
  | 'fail';
export type SkyMode = 'live' | 'picture';
export type SkyPlay = 'feather' | 'lightning' | 'redraw';

export interface SkyStats {
  /** Frames in the last second, and the longest wait between two of them in milliseconds. */
  fps: number;
  longest: number;
  mode: SkyMode;
  /** Milliseconds the graphics chip takes for a million pixels of the whole scene; null: not known. */
  cost: number | null;
  /** Size of the drawing in pixels, and the graphics chip. */
  width: number;
  height: number;
  chip: string;
}

export interface SkyEvents {
  /** There is something to see from now on. */
  onOpened(): void;
  /** This device cannot draw the sky, or only as a slide show: the page goes on without it. */
  onFailed(why: 'broken' | 'slow' | 'lost'): void;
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
  /** The page shows its last sky already: go on from that view instead of flying in. */
  settled: boolean,
) => SkyScene;
