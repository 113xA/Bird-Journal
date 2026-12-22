import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReference } from '@/db/DataProvider';
import { useNotice } from '@/features/birds/useBirds';
import { useLifeList } from '@/features/journal/useLifeList';
import { displayNames } from '@/features/species/names';
import { Float } from '@/shell/Float';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space, themes } from '@/ui/tokens';

import { awake, playCall, stopCall } from './birdCall';
import { switchSound } from './soundSwitch';
import { useSound } from './useSound';

const FIRST_MS = 15_000;
const LEAST_MS = 40_000;
const MORE_MS = 50_000;
/** Quieter than the call after a tick: these birds are farther away. */
const LOUD = 0.35;

/** With sounds on, now and then a bird the reader has met calls in the distance. */
export function KnownBirds() {
  const [sound] = useSound();
  useEffect(() => switchSound(sound), [sound]);
  return sound ? <Calls /> : null;
}

function Calls() {
  const { t, i18n } = useTranslation();
  const ref = useReference();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { list, taxa } = useLifeList();
  const path = usePathname();
  const [credit, setCredit] = useNotice<string>(8000);

  const known = list.flatMap((e) => taxa.get(e.speciesId) ?? []);
  // Bird pages have recordings of their own, and the recap tells its story alone.
  const quiet = path.startsWith('/species') || path.startsWith('/wrapped');
  const now = useRef({ known, quiet, dark: theme.dark, lang: i18n.language });
  useEffect(() => {
    now.current = { known, quiet, dark: theme.dark, lang: i18n.language };
  });
  useEffect(() => {
    if (quiet) stopCall();
  }, [quiet]);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const next = (ms: number) => {
      timer = setTimeout(() => void call(), ms);
    };
    const call = async () => {
      const { known: all, quiet: hush, dark, lang } = now.current;
      const birds = awake(all, dark);
      const bird = birds[Math.floor(Math.random() * birds.length)];
      if (bird && !hush && AppState.currentState === 'active') {
        const media = await playCall(ref, bird.id, LOUD);
        if (media && live) {
          const by = t('species.recordedBy', {
            author: media.author ?? t('common.notAvailable'),
            license: media.license,
          });
          const { primary } = displayNames(bird, lang === 'fr' ? 'fr' : 'en');
          setCredit(`♪ ${primary} · ${by}`);
        }
      }
      if (live) next(LEAST_MS + Math.random() * MORE_MS);
    };
    next(FIRST_MS);
    const away = AppState.addEventListener('change', (s) => s !== 'active' && stopCall());
    return () => {
      live = false;
      clearTimeout(timer);
      away.remove();
      stopCall();
    };
  }, [ref, setCredit, t]);

  if (!credit) return null;
  return (
    <Float>
      <View style={[styles.top, { top: insets.top + space.s }]} pointerEvents="none">
        <View
          style={[styles.card, { backgroundColor: themes[theme.dark ? 'dark' : 'light'].surface }]}
        >
          <Text variant="caption" numberOfLines={1}>
            {credit}
          </Text>
        </View>
      </View>
    </Float>
  );
}

const styles = StyleSheet.create({
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 1, // in front of the birds on the windows
    alignItems: 'center',
    paddingHorizontal: space.m,
  },
  card: { maxWidth: 420, borderRadius: 24, paddingHorizontal: space.m, paddingVertical: space.xs },
});
