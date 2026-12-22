import { useFocusEffect } from 'expo-router';
import { createContext, type RefObject, useCallback, useContext, useEffect } from 'react';

import type { RarityLevel } from '@/domain/rarity/score';
import type { DevBridge } from '@/features/dev/devMode';
import type { SkyEvents, SkyScene } from './scene';

export interface Fix {
  lat: number;
  lon: number;
}

/** What a page does with the birds on its windows and the falling feather. */
export type Handlers = Partial<Pick<SkyEvents, 'onVisitors' | 'onFeather'>>;

export interface ShellState {
  skyRef: RefObject<SkyScene | null>;
  /** The 3D sky is drawing. */
  running: boolean;
  /** Lies over every page: a card or a feather put here stays when the page changes or hides. */
  overlay: HTMLElement | null;
  /** Hears what the birds do. Returns how to stop. */
  listen: (handlers: Handlers) => () => void;
  /** The page in front has something to show. */
  setReady: () => void;
  setFix: (fix: Fix) => void;
  /** For the developer panel. */
  dev: DevBridge;
}

/** Where the two windows of a page become one: the same width as in the style sheets. */
export const NARROW = '(max-width: 860px), (max-height: 480px)';

export const ShellContext = createContext<ShellState | null>(null);

export function useShell(): ShellState {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error('No Shell above this page');
  return shell;
}

/**
 * While a page is in front, the glass flows to its windows and the sky moves to its height.
 * `level` null: the page moves the sky itself. `split`: a window beside the main one, which can
 * appear while the page is in front.
 */
export function useWindows(
  windows: readonly RefObject<HTMLElement | null>[],
  {
    ready = true,
    level = 'common',
    split = false,
  }: { ready?: boolean; level?: RarityLevel | null; split?: boolean } = {},
): void {
  const { skyRef, running, setReady } = useShell();
  useEffect(() => {
    if (ready) setReady();
  }, [ready, setReady]);
  useFocusEffect(
    useCallback(() => {
      const sky = skyRef.current;
      if (!running || !sky) return;
      // On a phone the page is one window with everything in it.
      const narrow = matchMedia(NARROW);
      const pour = () =>
        sky.setWindows(
          narrow.matches
            ? [null, windows[1]?.current?.parentElement ?? null]
            : windows.map((w) => w.current),
        );
      pour();
      if (level) sky.climb(level, 0.2);
      narrow.addEventListener('change', pour);
      return () => narrow.removeEventListener('change', pour);
      // The refs stay the same; `split` tells when another one is filled.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [skyRef, running, level, split]),
  );
}
