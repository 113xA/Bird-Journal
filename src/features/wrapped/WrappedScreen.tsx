import { router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useReference } from '@/db/DataProvider';
import { loadProfile } from '@/db/reference/profile';
import { RARITY_LEVELS, type RarityLevel } from '@/domain/rarity/score';
import { useRegionNames } from '@/features/places/useRegionNames';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';
import { latestValue, useAsync } from '@/ui/useAsync';

import { type Colors, GROUND } from './palette';
import { shareCard, warmUpShare } from './shareImage';
import { GROUND_OF, Slide, type SlideContext, type SlideKind, slidesFor } from './Slides';
import { SummaryCard } from './SummaryCard';
import { useWrapped } from './useWrapped';
import { Pressable } from '@/ui/touch';

/** Wrapped: the year in ~8 full-bleed screens. Tap right or left, or use the buttons. */
export function WrappedScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'fr';
  const db = useReference();
  const { year: param } = useLocalSearchParams<{ year: string }>();
  const year = Number(param);
  const { wrapped: w, lookup } = useWrapped(year);
  const [index, setIndex] = useState(0);
  const [sharing, setSharing] = useState<'idle' | 'busy' | 'failed'>('idle');
  const card = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => warmUpShare(), []);

  const countryIds = w
    ? [w.topCountry?.countryId, w.rarest?.countryId, w.rarest?.rarity.homeId].flatMap((x) =>
        x ? [x] : [],
      )
    : [];
  const countries = useRegionNames(countryIds);
  const rarestId = w?.rarest?.speciesId ?? null;
  const rarestImage = latestValue(
    useAsync(async () => {
      if (!rarestId) return undefined;
      const p = await loadProfile(db, rarestId);
      return p.media.find((m) => m.kind === 'image' && m.role === 'hero');
    }, [db, rarestId]),
  );

  // On the web the story is told in front of the sky, and climbs through it.
  const theme = useTheme();
  const groundOf = (k: SlideKind) =>
    Platform.OS === 'web'
      ? { bg: 'transparent', ink: theme.ink, soft: theme.secondary }
      : GROUND[GROUND_OF[k]];

  const close = () => (router.canGoBack() ? router.back() : router.replace('/stats'));

  if (!w) {
    return (
      <Ground g={groundOf('intro')}>
        <View style={styles.empty}>
          <Text style={{ color: groundOf('intro').ink }}>
            {t('wrapped.empty', { year: param })}
          </Text>
          <Pressable accessibilityRole="button" onPress={close} style={styles.button}>
            <Text weight="bold" style={{ color: groundOf('intro').ink }}>
              {t('wrapped.close')}
            </Text>
          </Pressable>
        </View>
      </Ground>
    );
  }

  const slides = slidesFor(w);
  const at = Math.min(index, slides.length - 1);
  const kind = slides[at] ?? 'intro';
  const g = groundOf(kind);
  const c: SlideContext = {
    g,
    w,
    t,
    lang,
    locale: i18n.language,
    taxon: lookup,
    country: (id) => (id ? countries.get(id) : undefined),
    rarestImage,
  };
  const next = () => setIndex(Math.min(at + 1, slides.length - 1));
  const prev = () => setIndex(Math.max(at - 1, 0));
  const share = async () => {
    setSharing('busy');
    try {
      await shareCard(card.current, t('wrapped.fileName', { year: w.year }));
      setSharing('idle');
    } catch {
      setSharing('failed');
    }
  };

  return (
    <Ground g={g} level={RARITY_LEVELS[Math.floor((at / slides.length) * RARITY_LEVELS.length)]}>
      <View style={styles.top}>
        <View
          style={styles.progress}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={t('wrapped.progress', { n: at + 1, total: slides.length })}
        >
          {slides.map((s, i) => (
            <View
              key={s}
              style={[styles.segment, { backgroundColor: g.ink, opacity: i <= at ? 1 : 0.3 }]}
            />
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('wrapped.close')}
          onPress={close}
          style={styles.close}
        >
          <Text weight="bold" style={{ color: g.ink, fontSize: 22 }}>
            ✕
          </Text>
        </Pressable>
      </View>

      <View style={styles.stage} key={kind}>
        {kind === 'card' ? (
          <View style={styles.cardSlide}>
            <SummaryCard c={c} viewRef={card} />
            <Pressable
              accessibilityRole="button"
              disabled={sharing === 'busy'}
              accessibilityState={{ disabled: sharing === 'busy' }}
              onPress={() => void share()}
              style={[styles.share, { backgroundColor: GROUND.loriot.bg }]}
            >
              <Text weight="bold" style={{ color: GROUND.loriot.ink }}>
                {sharing === 'busy' ? t('wrapped.sharing') : t('wrapped.share')}
              </Text>
            </Pressable>
            {sharing === 'failed' && (
              <Text accessibilityRole="alert" style={{ color: g.ink }}>
                {t('wrapped.shareFailed')}
              </Text>
            )}
          </View>
        ) : (
          <>
            <Slide kind={kind} c={c} />
            {/* Tap zones: left third goes back, the rest goes forward (story convention). */}
            <Pressable
              style={[StyleSheet.absoluteFill, styles.zoneLeft]}
              onPress={prev}
              accessible={false}
              importantForAccessibility="no"
            />
            <Pressable
              style={[StyleSheet.absoluteFill, styles.zoneRight]}
              onPress={next}
              accessible={false}
              importantForAccessibility="no"
            />
          </>
        )}
      </View>

      <View style={styles.nav}>
        <Pressable
          accessibilityRole="button"
          disabled={at === 0}
          accessibilityState={{ disabled: at === 0 }}
          onPress={prev}
          style={[styles.button, at === 0 && styles.hidden]}
        >
          <Text weight="medium" style={{ color: g.ink }}>
            {t('wrapped.previous')}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={at === slides.length - 1 ? close : next}
          style={styles.button}
        >
          <Text weight="bold" style={{ color: g.ink }}>
            {at === slides.length - 1 ? t('wrapped.done') : t('wrapped.next')}
          </Text>
        </Pressable>
      </View>
    </Ground>
  );
}

function Ground(p: { g: Colors; level?: RarityLevel; children: ReactNode }) {
  if (Platform.OS === 'web')
    return (
      <Page layout="story" kind="whole" level={p.level}>
        {p.children}
      </Page>
    );
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: p.g.bg }]}>{p.children}</SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.m,
    padding: space.l,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m,
    paddingTop: space.s,
  },
  progress: { flex: 1, flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 3, borderRadius: 2 },
  close: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: { flex: 1 },
  zoneLeft: { right: '67%' },
  zoneRight: { left: '33%' },
  cardSlide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.m,
    padding: space.m,
  },
  share: {
    minHeight: minTouchTarget,
    borderRadius: 24,
    paddingHorizontal: space.l,
    justifyContent: 'center',
  },
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: space.m,
    paddingBottom: space.s,
  },
  button: { minHeight: minTouchTarget, justifyContent: 'center', paddingHorizontal: space.s },
  hidden: { opacity: 0 },
});
