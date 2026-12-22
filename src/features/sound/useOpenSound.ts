import { useEffect } from 'react';

import { playEffect } from './effects';

/** Sounds when something opens, and again when it closes. */
export const useOpenSound = (): void => {
  useEffect(() => {
    playEffect('open');
    return () => playEffect('close');
  }, []);
};
