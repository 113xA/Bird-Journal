import type { ReactNode } from 'react';

/** Phones have no sky behind the app yet: the pages stand on their own ground. */
export function Shell({ children }: { children: ReactNode }) {
  return children;
}
