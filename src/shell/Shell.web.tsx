import './shell.css';

import { router, ThemeProvider, usePathname } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type DevBridge, useDevMode } from '@/features/dev/devMode';
import { useLifeList } from '@/features/journal/useLifeList';
import { FeatherFinder } from '@/features/birds/FeatherFinder.web';
import { hearActions } from '@/features/sound/actionSounds';
import { playEffect, setEffectSink } from '@/features/sound/effects';
import { usePageSound } from '@/features/sound/usePageSound';
import { onSoundSwitch } from '@/features/sound/soundSwitch';
import { useSound } from '@/features/sound/useSound';
import { ThemeContext } from '@/ui/theme';
import { readLastSky } from '@/web/curtain.web';

import { type Fix, type Handlers, ShellContext, type ShellState } from './context.web';
import { CLEAR, GLASS } from './glass';
import { useSky } from './useSky.web';
import { useWeather } from './useWeather.web';

const WAYS = [
  { to: '/', label: 'tabs.birds', icon: 'M2.5 14c2.5-5 7.5-6 9.5-1 2-5 7-4 9.5 1' },
  {
    to: '/journal',
    label: 'tabs.journal',
    icon: 'M5 17.5V6.5A2.5 2.5 0 0 1 7.5 4H19v16H7.5A2.5 2.5 0 0 1 5 17.5 2.5 2.5 0 0 1 7.5 15H19',
  },
  {
    to: '/map',
    label: 'tabs.map',
    icon: 'M12 21c4.5-5 7-8.2 7-11.5a7 7 0 0 0-14 0C5 12.8 7.5 16 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  },
  { to: '/stats', label: 'tabs.stats', icon: 'M5 20v-6M12 20V4M19 20v-10' },
  {
    to: '/settings',
    label: 'settings.title',
    icon: 'M4 8h8M18 8h2M4 16h2M12 16h8M15 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM9 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  },
] as const;

/** Shown on a phone, above the word. */
const Icon = ({ d }: { d: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
    <path
      d={d}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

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
  // The recap tells its story alone.
  const story = path.startsWith('/wrapped');
  const [ready, setReadyState] = useState(false);
  // Guessed from the clock until the scene knows where the sun is.
  const [dark, setDark] = useState(() => readLastSky()?.dark ?? new Date().getHours() % 19 < 7);
  const [fix, setFixState] = useState(lastPlace);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const handlers = useRef(new Set<Handlers>());

  const { skyRef, open, running, last, nth } = useSky(ready, back, front, {
    onTheme: setDark,
    onVisitors: (at) => handlers.current.forEach((h) => h.onVisitors?.(at)),
    onFeather: (at) => handlers.current.forEach((h) => h.onFeather?.(at)),
  });

  // Whole degrees: enough for the sun and the stars, and the clouds do not jump with the GPS.
  const lat = fix ? Math.round(fix.lat) : null;
  const lon = fix ? Math.round(fix.lon) : null;
  useEffect(() => {
    if (running && lat != null && lon != null) skyRef.current?.setPlace(lat, lon);
  }, [skyRef, running, lat, lon]);
  const dev = useDevMode();
  const realWeather = useWeather(fix, running);
  const weather = dev.weather ?? realWeather;
  useEffect(() => {
    if (running) skyRef.current?.setTest(dev.on ? dev.test : null);
  }, [skyRef, running, dev.on, dev.test]);
  useEffect(() => {
    if (running) skyRef.current?.setWeather(weather);
  }, [skyRef, running, weather]);
  const [sound] = useSound();
  useEffect(() => onSoundSwitch((on) => skyRef.current?.setSound(on)), [skyRef]);
  useEffect(() => {
    if (running) skyRef.current?.setSound(sound);
  }, [skyRef, running, sound]);
  // The flock is everything seen, wherever.
  const { length: seen } = useLifeList().list;
  useEffect(() => {
    if (running) skyRef.current?.setFlock(seen);
  }, [skyRef, running, seen]);
  useEffect(() => {
    if (running) skyRef.current?.setFeathers(!story);
  }, [skyRef, running, story]);
  useEffect(() => {
    setEffectSink((effect) => skyRef.current?.effect(effect));
    const stop = hearActions(playEffect);
    return () => {
      stop();
      setEffectSink(null);
    };
  }, [skyRef]);
  usePageSound(path);

  const [overlay, setOverlay] = useState<HTMLElement | null>(null);
  const setReady = useCallback(() => setReadyState(true), []);
  const listen = useCallback((mine: Handlers) => {
    handlers.current.add(mine);
    return () => {
      handlers.current.delete(mine);
    };
  }, []);
  const setFix = useCallback(({ lat: la, lon: lo }: Fix) => {
    const next = { lat: Math.round(la * 10) / 10, lon: Math.round(lo * 10) / 10 };
    setFixState((was) => (was?.lat === next.lat && was.lon === next.lon ? was : next));
    localStorage.setItem(PLACE_KEY, JSON.stringify(next));
  }, []);
  const bridge = useMemo<DevBridge>(
    () => ({
      play: (what) => skyRef.current?.play(what),
      climb: (level) => skyRef.current?.climb(level, 0.2),
      stats: () => skyRef.current?.stats() ?? null,
    }),
    [skyRef],
  );
  const state = useMemo<ShellState>(
    () => ({ skyRef, running, overlay, listen, setReady, setFix, dev: bridge }),
    [skyRef, running, overlay, listen, setReady, setFix, bridge],
  );

  const go = (to: (typeof WAYS)[number]['to']) => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate(to);
  };

  const [peek, setPeek] = useState(false);
  useEffect(() => {
    if (running) skyRef.current?.setPeek(peek);
  }, [peek, running, skyRef]);
  useEffect(() => {
    if (!peek) return;
    const back = (e: KeyboardEvent) => e.key === 'Escape' && setPeek(false);
    addEventListener('keydown', back);
    return () => removeEventListener('keydown', back);
  }, [peek]);

  const classes = [peek && 'peek', 'shell', ready && 'open', dark && 'dark', !open && 'plain'];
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
          <canvas key={`sky ${nth}`} ref={back} className="sky" aria-hidden />
          <div className="pages">
            <ThemeProvider value={CLEAR}>{children}</ThemeProvider>
          </div>
          {!story && (
            <nav className="ways" aria-label={t('tabs.ways')}>
              <button className="main" onClick={() => router.push('/add')}>
                <Icon d="M12 5v14M5 12h14" />
                <span>{t('tabs.add')}</span>
              </button>
              {WAYS.map((w) => (
                <button
                  key={w.to}
                  aria-current={path === w.to ? 'page' : undefined}
                  onClick={() => go(w.to)}
                >
                  <Icon d={w.icon} />
                  <span>{t(w.label)}</span>
                </button>
              ))}
            </nav>
          )}
          <button
            className="view"
            aria-pressed={peek}
            aria-label={peek ? undefined : t('tabs.view')}
            title={peek ? undefined : t('tabs.view')}
            onClick={() => setPeek((on) => !on)}
          >
            {peek ? (
              t('tabs.viewEnd')
            ) : (
              <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden fill="none">
                <circle cx="15.5" cy="6.5" r="2.5" fill="currentColor" />
                <path
                  d="M2 17.5 7.8 9l4 5.6 2.4-3 5.8 5.9Z"
                  fill="currentColor"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
          <canvas key={`air ${nth}`} ref={front} className="air" aria-hidden />
          <div ref={setOverlay} />
          <FeatherFinder />
        </div>
      </ThemeContext>
    </ShellContext>
  );
}
