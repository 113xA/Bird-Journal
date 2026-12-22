import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useShell } from '@/shell/context.web';

/** Over every page, and still there while the pages make way for the view. */
export function Float({ children }: { children: ReactNode }) {
  const { overlay } = useShell();
  return overlay && createPortal(children, overlay);
}
