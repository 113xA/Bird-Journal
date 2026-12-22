import { createContext, useContext } from 'react';

import type { RarityLevel } from '@/domain/rarity/score';

/** What a page tells the sky behind the app. On the web see `context.web.ts`. */
export interface ShellState {
  setFix: (fix: { lat: number; lon: number }) => void;
  /** The sky climbs to a bird's place. */
  setLevel: (level: RarityLevel) => void;
  /** A species was ticked. */
  celebrate: () => void;
}

const nothing = () => undefined;
/** Without a shell (in tests) nobody listens. */
export const ShellContext = createContext<ShellState>({
  setFix: nothing,
  setLevel: nothing,
  celebrate: nothing,
});

export const useShell = (): ShellState => useContext(ShellContext);
