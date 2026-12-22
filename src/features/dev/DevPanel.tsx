import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RARITY_LEVELS } from '@/domain/rarity/score';
import { FAIR, type Weather, weatherOf } from '@/domain/weather/weather';
import { useShell } from '@/shell/context';
import { Float } from '@/shell/Float';
import type { SkyStats } from '@/shell/scene';
import { Chip } from '@/ui/Chip';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space, themes } from '@/ui/tokens';

import { getDevMode, setDevTest, setDevWeather, useDevMode } from './devMode';
import { useRememberedDevMode, useSetDevMode } from './persist';

const WEATHERS: [string, Weather | null][] = [
  ['real', null],
  ['fair', FAIR],
  ['cloudy', weatherOf({ weather_code: 3, cloud_cover: 100 })],
  ['rain', weatherOf({ weather_code: 63 })],
  ['snow', weatherOf({ weather_code: 73, snow_depth: 0.1 })],
  ['fog', weatherOf({ weather_code: 45, visibility: 300 })],
  ['storm', weatherOf({ weather_code: 99, cloud_cover: 100, wind_speed_10m: 60 })],
];
const HOURS = [
  ['dawn', 7],
  ['noon', 13],
  ['dusk', 18],
  ['midnight', 0],
] as const;
const MODES = [
  ['auto', null],
  ['picture', 'picture'],
  ['live', 'live'],
] as const;
const PLAYS = ['feather', 'lightning', 'redraw'] as const;
const HOUR_MS = 3_600_000;
const RUN_MS = 5 * 60_000;

const shownTime = () => getDevMode().test.at ?? Date.now();
const setAt = (at: number | null) => setDevTest({ at });

function addMonths(months: number) {
  const date = new Date(shownTime());
  const day = date.getDate();
  date.setMonth(date.getMonth() + months);
  // 31 January and a month is the end of February, not March.
  if (date.getDate() !== day) date.setDate(0);
  setAt(date.getTime());
}

/** Keys of what the sky remembers about this device: its pace, the weather and its last pictures. */
const SKY_KEYS = [
  'bj-sky-cost',
  'sky-too-slow-2',
  'bj-weather',
  ...Array.from({ length: 8 }, (_, slot) => `bj-sky-${slot}`),
];
function forgetSky() {
  SKY_KEYS.forEach((key) => localStorage.removeItem(key));
  location.reload();
}

/** The developer panel, when developer mode is on. */
export function DevMode() {
  useRememberedDevMode();
  const { on } = useDevMode();
  return on ? (
    <Float>
      <DevPanel />
    </Float>
  ) : null;
}

function DevPanel() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { dev } = useShell();
  const { test, weather } = useDevMode();
  const setOn = useSetDevMode();
  const [folded, setFolded] = useState(false);
  const [running, setRunning] = useState(false);
  const [stats, setStats] = useState<SkyStats | null>(null);
  // Each second also moves the shown time on while it is the real one.
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = setInterval(() => {
      setStats(dev.stats());
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [dev]);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setAt(shownTime() + RUN_MS), 1000);
    return () => clearInterval(timer);
  }, [running]);

  const chip = (label: string, onPress: () => void, selected = false) => (
    <Chip key={label} label={label} selected={selected} onPress={onPress} />
  );
  /** A time picked by hand stops the run. */
  const pick = (at: number | null) => {
    setRunning(false);
    setAt(at);
  };
  const place = { top: insets.top + space.s };
  const surface = { backgroundColor: themes[theme.dark ? 'dark' : 'light'].surface };

  if (folded)
    return (
      <View style={[styles.panel, styles.folded, place, surface]}>
        {chip(t('dev.open'), () => setFolded(false))}
      </View>
    );
  return (
    <View style={[styles.panel, styles.open, place, surface, { maxHeight: height * 0.6 }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.line}>{chip(t('dev.fold'), () => setFolded(true))}</View>

        <Text variant="caption">
          {stats
            ? t('dev.stats', {
                fps: Math.round(stats.fps),
                longest: Math.round(stats.longest),
                mode: t(`dev.mode.${stats.mode}`),
                cost: stats.cost == null ? '–' : Math.round(stats.cost),
                width: stats.width,
                height: stats.height,
                chip: stats.chip,
              })
            : t('dev.noStats')}
        </Text>

        <Text weight="bold">{t('dev.time')}</Text>
        <Text>
          {new Date(test.at ?? now).toLocaleString(i18n.language, {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </Text>
        <View style={styles.line}>
          {chip(t('dev.now'), () => pick(null), test.at == null)}
          {chip(t('dev.hourBack'), () => pick(shownTime() - HOUR_MS))}
          {chip(t('dev.hourOn'), () => pick(shownTime() + HOUR_MS))}
          {HOURS.map(([name, hour]) =>
            chip(t(`dev.${name}`), () => pick(new Date().setHours(hour, 0, 0, 0))),
          )}
          {chip(t('dev.run'), () => setRunning(!running), running)}
          {chip(t('dev.monthBack'), () => addMonths(-1))}
          {chip(t('dev.monthOn'), () => addMonths(1))}
        </View>

        <Text weight="bold">{t('dev.weather')}</Text>
        <View style={styles.line}>
          {WEATHERS.map(([name, value]) =>
            chip(t(`dev.sky.${name}`), () => setDevWeather(value), weather === value),
          )}
        </View>

        <Text weight="bold">{t('dev.height')}</Text>
        <View style={styles.line}>
          {RARITY_LEVELS.map((level) => chip(t(`rarity.levels.${level}`), () => dev.climb(level)))}
        </View>

        <Text weight="bold">{t('dev.drawing')}</Text>
        <View style={styles.line}>
          {MODES.map(([name, mode]) =>
            chip(t(`dev.mode.${name}`), () => setDevTest({ mode }), test.mode === mode),
          )}
        </View>

        <Text weight="bold">{t('dev.actions')}</Text>
        <View style={styles.line}>
          {PLAYS.map((what) => chip(t(`dev.play.${what}`), () => dev.play(what)))}
          {Platform.OS === 'web' && chip(t('dev.forget'), forgetSky)}
          {chip(t('dev.off'), () => setOn(false))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', left: space.s, zIndex: 100, borderRadius: 20 },
  open: { width: 320, maxWidth: '95%' },
  folded: { padding: space.xs },
  content: { padding: space.m, gap: space.s },
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
