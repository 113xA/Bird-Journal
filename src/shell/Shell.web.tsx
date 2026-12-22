import './shell.css';

import { DefaultTheme, router, ThemeProvider, usePathname } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useLifeList } from '@/features/journal/useLifeList';
import { ThemeContext } from '@/ui/theme';
import { type Theme, themes } from '@/ui/tokens';
import { readLastSky } from '@/web/curtain.web';

import { type Fix, type Handlers, ShellContext, type ShellState } from './context.web';
import { useSky } from './useSky.web';
import { useWeather } from './useWeather.web';

const WAYS = [
  { to: '/', label: 'tabs.birds' },
  { to: '/journal', label: 'tabs.journal' },
  { to: '/map', label: 'tabs.map' },
  { to: '/stats', label: 'tabs.stats' },
  { to: '/settings', label: 'settings.title' },
] as const;

/** On glass there is no ground of its own; what lies on it is a sheet that lets some sky through. */
const GLASS: Record<'light' | 'dark', Theme> = {
  light: { ...themes.light, surface: 'rgba(238, 245, 251, 0.86)' },
  dark: { ...themes.dark, surface: 'rgba(20, 30, 44, 0.86)' },
};

/** The navigator draws no ground either. */
const CLEAR = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: 'transparent' },
};

const PLACE_KEY = 'bj-place';
/** Where the sky was last seen from, so that every page opens under the right one. */
function lastPlace(): Fix | null {
  try {
    return JSON.parse(localStorage.getItem(PLACE_KEY) ?? 'null') as Fix | null;
  } catch {
    return null;
  }
}

/** The sky behind the whole app, and the way from page to page. The pages are windows in front. */
export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const path = usePathname();
  const [ready, setReadyState] = useState(false);
  // Guessed from the clock until the scene knows where the sun is.
  const [dark, setDark] = useState(() => readLastSky()?.dark ?? new Date().getHours() % 19 < 7);
  const [fix, setFixState] = useState(lastPlace);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const handlers = useRef<Handlers>({});

  const { skyRef, open, running, last } = useSky(ready, back, front, {
    onTheme: setDark,
    onVisitors: (at) => handlers.current.onVisitors?.(at),
    onFeather: (at) => handlers.current.onFeather?.(at),
  });

  // Whole degrees: enough for the sun and the stars, and the clouds do not jump with the GPS.
  const lat = fix ? Math.round(fix.lat) : null;
  const lon = fix ? Math.round(fix.lon) : null;
  useEffect(() => {
    if (running && lat != null && lon != null) skyRef.current?.setPlace(lat, lon);
  }, [skyRef, running, lat, lon]);
  const weather = useWeather(fix, running);
  useEffect(() => {
    if (running) skyRef.current?.setWeather(weather);
  }, [skyRef, running, weather]);
  // The flock is everything seen, wherever.
  const { length: seen } = useLifeList().list;
  useEffect(() => {
    if (running) skyRef.current?.setFlock(seen);
  }, [skyRef, running, seen]);
  useEffect(() => {
    if (running) skyRef.current?.setFeathers(path === '/');
  }, [skyRef, running, path]);

  const setReady = useCallback(() => setReadyState(true), []);
  const listen = useCallback((mine: Handlers) => {
    handlers.current = mine;
    return () => {
      if (handlers.current === mine) handlers.current = {};
    };
  }, []);
  const setFix = useCallback(({ lat: la, lon: lo }: Fix) => {
    const next = { lat: Math.round(la * 10) / 10, lon: Math.round(lo * 10) / 10 };
    setFixState((was) => (was?.lat === next.lat && was.lon === next.lon ? was : next));
    localStorage.setItem(PLACE_KEY, JSON.stringify(next));
  }, []);
  const state = useMemo<ShellState>(
    () => ({ skyRef, running, listen, setReady, setFix }),
    [skyRef, running, listen, setReady, setFix],
  );

  const go = (to: (typeof WAYS)[number]['to']) => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate(to);
  };

  const classes = ['shell', ready && 'open', dark && 'dark', !open && !last && 'plain'];
  return (
    <ShellContext value={state}>
      <ThemeContext value={GLASS[dark ? 'dark' : 'light']}>
        <div
          className={classes.filter(Boolean).join(' ')}
          onPointerDown={(e) => {
            skyRef.current?.skip();
            // A click on the open sky lets go a pinch of seeds.
            const onSky = !(e.target as Element).closest('.pane, .card, .toast, .met, button, nav');
            if (open && onSky) skyRef.current?.scatter({ x: e.clientX, y: e.clientY });
          }}
        >
          {last && <img className="last" src={last.image} alt="" />}
          <canvas ref={back} className="sky" aria-hidden />
          <div className="pages">
            <ThemeProvider value={CLEAR}>{children}</ThemeProvider>
          </div>
          {!path.startsWith('/wrapped') && (
            <nav className="ways" aria-label={t('tabs.ways')}>
              <button className="main" onClick={() => router.push('/add')}>
                {t('tabs.add')}
              </button>
              {WAYS.map((w) => (
                <button
                  key={w.to}
                  aria-current={path === w.to ? 'page' : undefined}
                  onClick={() => go(w.to)}
                >
                  {t(w.label)}
                </button>
              ))}
            </nav>
          )}
          <canvas ref={front} className="air" aria-hidden />
        </div>
      </ThemeContext>
    </ShellContext>
  );
}
