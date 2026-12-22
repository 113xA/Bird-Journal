import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router, ThemeProvider, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, useColorScheme, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import type { RarityLevel } from '@/domain/rarity/score';
import { type DevBridge, useDevMode } from '@/features/dev/devMode';
import { useLifeList } from '@/features/journal/useLifeList';
import { setEffectSink } from '@/features/sound/effects';
import { usePageSound } from '@/features/sound/usePageSound';
import { useSound } from '@/features/sound/useSound';
import { bottomInset } from '@/ui/bottomInset';
import { Text } from '@/ui/Text';
import { ThemeContext } from '@/ui/theme';

import { ShellContext, type ShellState } from './context';
import { CLEAR, GLASS } from './glass';
import type { SkyStats } from './scene';
import { useWeather } from './useWeather';
import { Pressable } from '@/ui/touch';

/** The scene of the web app without its pages, see `scene/app.html`. */
const SITE = 'https://bird-journal-chi.vercel.app';
const SKY = `${SITE}/scene/app.html`;

const WAYS = [
  { to: '/', label: 'tabs.birds', icon: 'checklist' },
  { to: '/journal', label: 'tabs.journal', icon: 'menu-book' },
  { to: '/map', label: 'tabs.map', icon: 'place' },
  { to: '/stats', label: 'tabs.stats', icon: 'insights' },
  { to: '/settings', label: 'settings.title', icon: 'tune' },
] as const;

const SIDE = 8;
/** The strip of sky above the window. */
const STRIP = 78;
const BAR = 60;
const RADIUS = 32;

type Message =
  | { type: 'ready' }
  | { type: 'opened' }
  | { type: 'failed'; why: string }
  | { type: 'theme'; dark: boolean }
  /** Once a second while the developer panel tests the sky. */
  | { type: 'stats'; stats: SkyStats };

/**
 * The sky behind the app, one glass window that holds every page, and the ways between them. The
 * sky is the scene of the web app in a web view; until it is there, or when it cannot come, a
 * painted one is in its place.
 */
export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const deviceDark = useColorScheme() === 'dark';
  const web = useRef<WebView<object>>(null);
  const [sky, setSky] = useState<'coming' | 'ready' | 'open' | 'none'>('coming');
  const [skyDark, setSkyDark] = useState<boolean | null>(null);
  const [fix, setFixState] = useState<{ lat: number; lon: number } | null>(null);
  const [level, setLevel] = useState<RarityLevel>('common');
  const [peek, setPeek] = useState(false);
  const [paused, setPaused] = useState(false);
  const { length: flock } = useLifeList().list;
  const running = sky === 'ready' || sky === 'open';
  const [sound] = useSound();
  usePageSound(path);
  const dev = useDevMode();
  const realWeather = useWeather(fix, running && !paused);
  const weather = dev.weather ?? realWeather;
  const test = dev.on ? dev.test : null;
  const stats = useRef<SkyStats | null>(null);

  const open = sky === 'open';
  const dark = open && skyDark != null ? skyDark : deviceDark;
  const theme = GLASS[dark ? 'dark' : 'light'];
  const sheet = dark ? 'rgba(20, 30, 44, 0.72)' : 'rgba(238, 245, 251, 0.78)';
  // The recap tells its story without the ways.
  const story = path.startsWith('/wrapped');
  const low = Math.max(SIDE, bottomInset(insets.bottom) - 8);
  const top = insets.top + STRIP;
  const bottom = story ? low : low + BAR + SIDE;

  const run = useCallback((js: string) => web.current?.injectJavaScript(`${js}; true;`), []);
  const want = useMemo(
    () =>
      JSON.stringify({
        frame: { top, bottom, left: SIDE, right: SIDE, radius: RADIUS },
        fix,
        weather,
        flock,
        level,
        peek,
        paused,
        sound,
        test,
      }),
    [top, bottom, fix, weather, flock, level, peek, paused, sound, test],
  );
  useEffect(() => {
    if (running) run(`window.show(${want})`);
  }, [running, run, want]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setPaused(state !== 'active'));
    return () => sub.remove();
  }, []);

  const setFix = useCallback((next: { lat: number; lon: number }) => {
    // The sky does not need to know more than about 10 km.
    const lat = Math.round(next.lat * 10) / 10;
    const lon = Math.round(next.lon * 10) / 10;
    setFixState((was) => (was?.lat === lat && was.lon === lon ? was : { lat, lon }));
  }, []);
  useEffect(() => {
    if (!running || !sound) return;
    setEffectSink((effect) => run(`window.effect?.('${effect}')`));
    return () => setEffectSink(null);
  }, [running, sound, run]);
  const bridge = useMemo<DevBridge>(
    () => ({
      play: (what) => run(`window.play?.(${JSON.stringify(what)})`),
      climb: setLevel,
      stats: () => stats.current,
    }),
    [run],
  );
  const state = useMemo<ShellState>(
    () => ({ setFix, setLevel, celebrate: () => run('window.celebrate?.()'), dev: bridge }),
    [setFix, run, bridge],
  );

  const onMessage = (e: WebViewMessageEvent) => {
    const message = JSON.parse(e.nativeEvent.data) as Message;
    if (message.type === 'ready') setSky('ready');
    else if (message.type === 'opened') setSky('open');
    else if (message.type === 'theme') setSkyDark(message.dark);
    else if (message.type === 'stats') stats.current = message.stats;
    else setSky('none');
  };
  const gone = () => setSky('none');
  const go = (to: (typeof WAYS)[number]['to']) => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate(to);
  };
  const hidden = peek && styles.hidden;

  return (
    <ShellContext value={state}>
      <ThemeContext value={theme}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <View style={styles.root}>
          {sky !== 'none' && (
            <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
              <WebView<object>
                ref={web}
                source={{ uri: SKY }}
                originWhitelist={[SITE]}
                onMessage={onMessage}
                onError={gone}
                onHttpError={gone}
                onRenderProcessGone={gone}
                overScrollMode="never"
                scrollEnabled={false}
                // The touches land on the app, not on the sky. It is silent until switched on.
                mediaPlaybackRequiresUserAction={false}
                style={styles.web}
              />
            </View>
          )}
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              styles.slow,
              { opacity: open ? 0 : 1, experimental_backgroundImage: dark ? NIGHT : DAY },
            ]}
          />
          <Animated.View
            pointerEvents={peek ? 'none' : 'auto'}
            style={[
              styles.window,
              styles.quick,
              { top, bottom, backgroundColor: open ? 'transparent' : sheet },
              hidden,
            ]}
          >
            {/* The pages start at the edges of the window, not of the screen. */}
            <SafeAreaProvider style={styles.pages}>
              <ThemeProvider value={CLEAR}>{children}</ThemeProvider>
            </SafeAreaProvider>
          </Animated.View>
          {!story && (
            <Animated.View
              accessibilityLabel={t('tabs.ways')}
              pointerEvents={peek ? 'none' : 'auto'}
              style={[styles.ways, styles.quick, { bottom: low, backgroundColor: sheet }, hidden]}
            >
              <Pressable
                accessibilityRole="button"
                testID="add-button"
                onPress={() => router.push('/add')}
                style={[styles.way, { backgroundColor: theme.ink }]}
              >
                <MaterialIcons name="add" size={22} color={theme.onInk} />
                <Text weight="medium" tone="onInk" style={styles.word} numberOfLines={1}>
                  {t('tabs.add')}
                </Text>
              </Pressable>
              {WAYS.map((w) => {
                const here = path === w.to;
                return (
                  <Pressable
                    key={w.to}
                    accessibilityRole="button"
                    accessibilityState={{ selected: here }}
                    onPress={() => go(w.to)}
                    style={[styles.way, here && { backgroundColor: theme.well }]}
                  >
                    <MaterialIcons name={w.icon} size={22} color={theme.ink} />
                    <Text
                      weight={here ? 'medium' : 'regular'}
                      style={styles.word}
                      numberOfLines={1}
                    >
                      {t(w.label)}
                    </Text>
                  </Pressable>
                );
              })}
            </Animated.View>
          )}
          {open && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(peek ? 'tabs.viewEnd' : 'tabs.view')}
              onPress={() => setPeek(!peek)}
              style={[styles.view, { top: insets.top + 9, backgroundColor: sheet }]}
            >
              {peek ? (
                <Text weight="medium">{t('tabs.viewEnd')}</Text>
              ) : (
                <MaterialIcons name="landscape" size={24} color={theme.ink} />
              )}
            </Pressable>
          )}
        </View>
      </ThemeContext>
    </ShellContext>
  );
}

const DAY = 'linear-gradient(#5f9fd6, #a9cfe9 55%, #dcebf3)';
const NIGHT = 'linear-gradient(#0a1424, #1d3048 60%, #35475c)';

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#a9cfe9' },
  web: { flex: 1, backgroundColor: 'transparent' },
  slow: { transitionProperty: 'opacity', transitionDuration: 1400 },
  quick: { transitionProperty: 'opacity', transitionDuration: 350 },
  hidden: { opacity: 0 },
  window: {
    position: 'absolute',
    left: SIDE,
    right: SIDE,
    borderRadius: RADIUS,
    overflow: 'hidden',
    opacity: 1,
  },
  pages: { flex: 1 },
  ways: {
    position: 'absolute',
    left: SIDE,
    right: SIDE,
    height: BAR,
    flexDirection: 'row',
    padding: 5,
    borderRadius: BAR / 2,
    opacity: 1,
  },
  way: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: BAR / 2 - 5 },
  word: { fontSize: 11, lineHeight: 14 },
  view: {
    position: 'absolute',
    right: SIDE + 2,
    minWidth: 44,
    height: 44,
    paddingHorizontal: 10,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
