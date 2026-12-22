import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';

import {
  type LastSky,
  liftCurtain,
  raiseCurtain,
  readLastSky,
  saveLastSky,
} from '@/web/curtain.web';

import type { CreateSky, SkyEvents, SkyScene } from './scene';

declare global {
  interface Window {
    createSky?: CreateSky;
    /** The running scene, for checks from the console in development. */
    sky?: SkyScene;
  }
}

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

const SLOW_KEY = 'sky-too-slow-2';
const WEEK_MS = 7 * 24 * 3600_000;
/** Not on a device that was too slow for it this week, nor for someone who is saving data. */
const suited = () => {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return (
    !connection?.saveData && Date.now() - Number(localStorage.getItem(SLOW_KEY) ?? 0) > WEEK_MS
  );
};

/** On a slow connection the page opens without its sky after this long. */
const PATIENCE_MS = 10_000;
const SNAPSHOT_MS = 5 * 60_000;
/** iOS takes the graphics away from a page left in the background: so often they are asked back. */
const REVIVALS = 5;

/**
 * Runs the 3D sky on the two canvases once `ready` (the list is there to read). Until it is `open`,
 * the page stands on `last`, the sky of an earlier visit, or stays behind the loading screen if there
 * is none. Where the 3D sky is not possible it keeps a painted one.
 */
export function useSky(
  ready: boolean,
  back: RefObject<HTMLCanvasElement | null>,
  front: RefObject<HTMLCanvasElement | null>,
  events: Omit<SkyEvents, 'onOpened' | 'onFailed'>,
) {
  const skyRef = useRef<SkyScene | null>(null);
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  /** Which sky this is. A canvas that lost its graphics is of no more use: each sky has new ones. */
  const [nth, setNth] = useState(0);
  const [last] = useState<LastSky | null>(() => (suited() ? readLastSky() : null));
  /** The 3D sky cannot come, or takes too long to wait for. */
  const [without, setWithout] = useState(false);
  const latest = useRef(events);
  const darkNow = useRef(false);
  useEffect(() => {
    latest.current = events;
  });

  const covered = !ready || (suited() && !last && !open && !without && nth === 0);
  useLayoutEffect(() => {
    if (covered) raiseCurtain();
    else liftCurtain();
    return liftCurtain;
  }, [covered]);
  useEffect(() => {
    if (!ready || open) return;
    const timer = setTimeout(() => setWithout(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [ready, open]);

  // Keeps a picture of the sky for the start of the next visit.
  useEffect(() => {
    if (!open) return;
    let timer: ReturnType<typeof setTimeout>;
    let live = true;
    const keep = async () => {
      // Again soon when the reader is busy or up high.
      timer = setTimeout(() => void keep(), 10_000);
      if (document.hidden) return;
      const image = await skyRef.current?.snapshot();
      if (!image || !live) return;
      saveLastSky({ image, dark: darkNow.current });
      clearTimeout(timer);
      timer = setTimeout(() => void keep(), SNAPSHOT_MS);
    };
    timer = setTimeout(() => void keep(), 6000);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    if (!ready || !suited()) return;
    let live = true;
    loadScene()
      .then((create) => {
        if (!live || !back.current || !front.current) return;
        const sky = create(
          back.current,
          front.current,
          {
            onOpened: () => setOpen(true),
            onFailed: (why) => {
              if (why === 'slow') localStorage.setItem(SLOW_KEY, String(Date.now()));
              // After the frame that failed, which still uses it.
              setTimeout(() => {
                if (!live) return;
                skyRef.current?.dispose();
                skyRef.current = null;
                setRunning(false);
                setOpen(false);
                if (why === 'lost' && nth < REVIVALS) setNth(nth + 1);
                else setWithout(true);
              });
            },
            onTheme: (dark) => {
              darkNow.current = dark;
              latest.current.onTheme(dark);
            },
            onVisitors: (at) => latest.current.onVisitors(at),
            onFeather: (at) => latest.current.onFeather(at),
          },
          last != null || nth > 0,
        );
        skyRef.current = sky;
        if (__DEV__) window.sky = sky;
        setRunning(true);
      })
      // No WebGL, or no connection: the plain page has everything.
      .catch(() => live && setWithout(true));
    return () => {
      live = false;
      skyRef.current?.dispose();
      skyRef.current = null;
      setRunning(false);
      setOpen(false);
    };
  }, [ready, back, front, last, nth]);

  return { skyRef, open, running, last, nth };
}
