import { type RefObject, useEffect, useRef, useState } from 'react';

import type { CreateSky, SkyEvents, SkyScene } from './scene';

declare global {
  interface Window {
    createSky?: CreateSky;
    /** The running scene, for checks from the console in development. */
    sky?: SkyScene;
  }
}

/** The page does not wait longer than this for the sky. */
const PATIENCE_MS = 4000;

let script: Promise<CreateSky> | null = null;
/** The scene is a separate file (`npm run scene:build`), so the app itself stays small. */
function loadScene(): Promise<CreateSky> {
  script ??= new Promise<CreateSky>((resolve, reject) => {
    const el = document.createElement('script');
    el.type = 'module';
    el.src = '/scene/scene.js';
    el.onload = () =>
      window.createSky ? resolve(window.createSky) : reject(new Error('No scene in scene.js'));
    el.onerror = () => reject(new Error('The scene could not be loaded'));
    document.head.append(el);
  }).catch((e: unknown) => {
    script = null; // so the next visit tries again
    throw e;
  });
  return script;
}

/** Phones and tablets get the plain page until milestone 11 tunes the scene for them. */
const suited = () => innerWidth > 860 && matchMedia('(hover: hover) and (pointer: fine)').matches;

export type SkyPhase =
  /** The page waits for the sky: nothing on the glass yet. */
  | 'opening'
  /** No 3D sky, or not yet: a painted one. */
  | 'plain'
  | 'open';

/**
 * Runs the 3D sky on the two canvases once `ready` (the list is there to read). The page shows
 * itself without the sky when that takes too long or is not possible.
 */
export function useSky(
  ready: boolean,
  back: RefObject<HTMLCanvasElement | null>,
  front: RefObject<HTMLCanvasElement | null>,
  events: Omit<SkyEvents, 'onOpened'>,
) {
  const skyRef = useRef<SkyScene | null>(null);
  const [phase, setPhase] = useState<SkyPhase>(() => (suited() ? 'opening' : 'plain'));
  const [running, setRunning] = useState(false);
  const latest = useRef(events);
  useEffect(() => {
    latest.current = events;
  });

  useEffect(() => {
    if (!ready || !suited()) return;
    let live = true;
    const late = setTimeout(() => setPhase((p) => (p === 'opening' ? 'plain' : p)), PATIENCE_MS);
    loadScene()
      .then((create) => {
        if (!live || !back.current || !front.current) return;
        const sky = create(back.current, front.current, {
          onOpened: () => setPhase('open'),
          onTheme: (dark) => latest.current.onTheme(dark),
          onVisitors: (at) => latest.current.onVisitors(at),
          onFeather: (at) => latest.current.onFeather(at),
        });
        skyRef.current = sky;
        if (__DEV__) window.sky = sky;
        setRunning(true);
      })
      // No WebGL, or no connection: the plain page has everything.
      .catch(() => live && setPhase('plain'));
    return () => {
      live = false;
      clearTimeout(late);
      skyRef.current?.dispose();
      skyRef.current = null;
      setRunning(false);
    };
  }, [ready, back, front]);

  return { skyRef, phase, running };
}
