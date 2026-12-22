import { useEffect, useRef } from 'react';

import { playEffect } from './effects';

/** A page turns: whichever way the reader went there. */
export function usePageSound(path: string): void {
  const was = useRef(path);
  useEffect(() => {
    if (was.current !== path) playEffect('page');
    was.current = path;
  }, [path]);
}
