import { router } from 'expo-router';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { NARROW, useWindows } from '@/shell/context.web';

import type { PageProps } from './Page';

/** Space between the edge of a list and the edge of its window. */
export const GUTTER = matchMedia(NARROW).matches ? 20 : 32;

export function Page({
  title,
  back = false,
  aside,
  kind = 'flow',
  layout,
  level = 'common',
  children,
}: PageProps) {
  const { t } = useTranslation();
  const small = useRef<HTMLElement>(null);
  const large = useRef<HTMLElement>(null);
  useWindows([small, large], { level, split: aside != null });

  const button = back && (
    <button
      type="button"
      className={title == null ? 'back over' : 'back'}
      aria-label={t('common.back')}
      onClick={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
        <path
          d="M12.5 4 6.5 10l6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
  const head =
    title == null ? (
      button
    ) : (
      <header className="head">
        {button}
        <h1>{title}</h1>
      </header>
    );
  const classes = ['page', layout, !aside && !layout && 'single', kind !== 'flow' && 'fill'];
  return (
    <div className={classes.filter(Boolean).join(' ')}>
      {aside != null && (
        <aside ref={small} className="pane">
          <div className={layout === 'photo' ? 'inside' : 'inside flow'}>
            {head}
            {aside}
          </div>
        </aside>
      )}
      <main ref={large} className="pane">
        <div className={kind === 'list' ? 'inside' : `inside ${kind}`}>
          {aside == null && head}
          {children}
        </div>
      </main>
    </div>
  );
}
