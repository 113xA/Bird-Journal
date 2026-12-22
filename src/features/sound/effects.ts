import type { SkyEffect } from '@/shell/scene';

let play: ((effect: SkyEffect) => void) | null = null;

/** The shell says where effects are heard: in the scene behind the app. */
export const setEffectSink = (sink: typeof play): void => {
  play = sink;
};

/** A short sound for something that was done. Nothing is heard unless sounds are on. */
export const playEffect = (effect: SkyEffect): void => play?.(effect);
