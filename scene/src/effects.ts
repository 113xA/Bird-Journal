import type { SkyEffect } from '@/shell/scene';

/** What is done, and what happens in the scene itself. */
export type Effect = SkyEffect | 'seeds' | 'chirp' | 'feather' | 'rise' | 'sink';

/** Everything a sound is made with. Times are in seconds from now, `loud` from 0 to 1. */
export interface Kit {
  /** Something solid is struck: it rings at these pitches and dies away. */
  knock(at: number, pitches: number[], fade: number, loud: number): void;
  /** A drop of water. */
  drop(at: number, pitch: number, loud: number): void;
  /** Air, paper or leaves: noise around one pitch that moves to another. */
  brush(at: number, long: number, from: number, to: number, loud: number, narrow?: number): void;
  /** One whistled note that slides, with a warble. */
  whistle(at: number, long: number, from: number, to: number, loud: number, warble?: number): void;
}

const some = (low: number, high: number) => low + Math.random() * (high - low);
const WOOD = [410, 1040, 1830];

/** Natural things, soft and short: wood, water, paper, seeds, feathers and air. */
export const EFFECTS: Record<Effect, (kit: Kit) => void> = {
  tap: (k) => k.knock(0, WOOD, 0.045, 0.3),
  type: (k) => k.brush(0, 0.03, some(2600, 4200), 2400, 0.12),
  on: (k) => {
    k.knock(0, WOOD, 0.04, 0.24);
    k.knock(0.07, [620, 1500], 0.06, 0.3);
  },
  off: (k) => {
    k.knock(0, [620, 1500], 0.04, 0.24);
    k.knock(0.07, WOOD, 0.06, 0.3);
  },
  // Paper comes in small tears, not in one stroke.
  page: (k) => {
    for (let i = 0; i < 5; i++)
      k.brush(i * 0.045, some(0.06, 0.11), some(1500, 2600), some(3200, 5200), 0.2 - i * 0.025);
  },
  open: (k) => k.brush(0, 0.32, 380, 1500, 0.3, 1.4),
  close: (k) => k.brush(0, 0.26, 1300, 340, 0.26, 1.4),
  add: (k) => {
    k.knock(0, WOOD, 0.06, 0.3);
    k.drop(0.09, 620, 0.32);
    k.drop(0.21, 930, 0.36);
  },
  remove: (k) => {
    k.brush(0, 0.12, 3000, 1200, 0.24);
    k.brush(0.1, 0.16, 2200, 700, 0.2);
    k.knock(0.2, [240, 520], 0.09, 0.3);
  },
  undo: (k) => {
    k.drop(0, 930, 0.3);
    k.drop(0.12, 620, 0.3);
  },
  done: (k) => {
    k.drop(0, 620, 0.3);
    k.drop(0.12, 780, 0.3);
    k.drop(0.25, 1170, 0.36);
  },
  fail: (k) => {
    k.knock(0, [170, 330], 0.12, 0.5);
    k.knock(0.16, [140, 290], 0.16, 0.5);
  },
  seeds: (k) => {
    for (let i = 0; i < 14; i++)
      k.knock(
        0.05 + Math.pow(Math.random(), 1.6) * 0.6,
        [some(2100, 4300)],
        0.012,
        some(0.05, 0.14),
      );
  },
  chirp: (k) => {
    k.whistle(0, 0.09, 3100, 4300, 0.16);
    k.whistle(0.14, 0.07, 4200, 3300, 0.16);
    k.whistle(0.25, 0.13, 3400, 4700, 0.18, 30);
  },
  feather: (k) => {
    k.brush(0, 0.5, 2400, 6500, 0.16, 2.5);
    k.drop(0.12, 1240, 0.18);
    k.drop(0.26, 1860, 0.16);
  },
  // The air on the way up or down.
  rise: (k) => k.brush(0, 1.9, 260, 1250, 0.42, 1.1),
  sink: (k) => k.brush(0, 1.7, 1050, 230, 0.38, 1.1),
};

/** Phrases of made-up small birds, far away in the trees. */
export const SONGS: ((kit: Kit) => void)[] = [
  // A trill.
  (k) => {
    const pitch = some(3800, 5200),
      notes = Math.round(some(7, 14));
    for (let i = 0; i < notes; i++) k.whistle(i * 0.065, 0.04, pitch * 1.1, pitch * 0.9, 0.5);
  },
  // Two notes, again and again.
  (k) => {
    const pitch = some(3300, 4300),
      times = Math.round(some(3, 5));
    for (let i = 0; i < times; i++) {
      k.whistle(i * 0.36, 0.13, pitch * 1.25, pitch * 1.22, 0.5);
      k.whistle(i * 0.36 + 0.17, 0.14, pitch, pitch * 0.97, 0.5);
    }
  },
  // A low flute, in slow slides.
  (k) => {
    let at = 0;
    for (let i = 0; i < 4; i++) {
      const long = some(0.14, 0.34);
      k.whistle(at, long, some(1700, 2500), some(1700, 2900), 0.55, i === 3 ? 26 : 0);
      at += long + some(0.05, 0.16);
    }
  },
  // Quick chatter.
  (k) => {
    for (let i = 0; i < 9; i++)
      k.whistle(i * some(0.08, 0.1), 0.05, some(2900, 5200), some(2900, 5200), 0.4);
  },
];
