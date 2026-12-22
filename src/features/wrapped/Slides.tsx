import { Image } from 'expo-image';
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import type { Media, TaxonSummary } from '@/db/reference/types';
import type { Wrapped } from '@/domain/wrapped/wrapped';
import { formatDay } from '@/features/places/formatDay';
import { whyLine } from '@/features/rarity/why';
import { displayNames } from '@/features/species/names';
import { Text } from '@/ui/Text';
import { fonts } from '@/ui/theme';
import { space } from '@/ui/tokens';

import { type Colors, GROUND, type Ground } from './palette';

export type SlideKind =
  'intro' | 'lifers' | 'rarest' | 'months' | 'mostSeen' | 'family' | 'places' | 'badges' | 'card';

export interface SlideContext {
  g: Colors;
  w: Wrapped;
  t: TFunction;
  lang: 'fr' | 'en';
  locale: string;
  taxon: (id: string) => TaxonSummary | undefined;
  country: (id: string | null) => string | undefined;
  rarestImage: Media | undefined;
}

export const GROUND_OF: Record<SlideKind, Ground> = {
  intro: 'nuit',
  lifers: 'loriot',
  rarest: 'nuit',
  months: 'martinPecheur',
  mostSeen: 'heron',
  family: 'nuit',
  places: 'martinPecheur',
  badges: 'loriot',
  card: 'heron',
};

/** Slides that have something to show, in story order. */
export function slidesFor(w: Wrapped): SlideKind[] {
  const out: SlideKind[] = ['intro'];
  if (w.lifers.length) out.push('lifers');
  if (w.rarest) out.push('rarest');
  out.push('months');
  if (w.mostSeen) out.push('mostSeen');
  if (w.topFamily) out.push('family');
  if (w.countries) out.push('places');
  if (w.badges.length) out.push('badges');
  out.push('card');
  return out;
}

const name = (c: SlideContext, id: string) => {
  const tx = c.taxon(id);
  return tx ? displayNames(tx, c.lang) : { primary: id, latin: '', secondary: null };
};

/** The one choreographed sequence (DESIGN.md): the figure rises, then the words fade in. */
function Big({ children, color }: { children: ReactNode; color: string }) {
  return (
    <Animated.View entering={FadeInDown.duration(600)}>
      <Text weight="bold" style={[styles.big, { color }]}>
        {children}
      </Text>
    </Animated.View>
  );
}

function Line({
  children,
  color,
  delay = 300,
  size = 'body',
}: {
  children: ReactNode;
  color: string;
  delay?: number;
  size?: 'body' | 'title' | 'secondary';
}) {
  return (
    <Animated.View entering={FadeIn.delay(delay).duration(500)}>
      <Text variant={size} style={[styles.center, { color }]}>
        {children}
      </Text>
    </Animated.View>
  );
}

export function Slide({ kind, c }: { kind: SlideKind; c: SlideContext }) {
  const { g, w, t } = c;
  switch (kind) {
    case 'intro':
      return (
        <View style={styles.body}>
          <Line color={g.soft} delay={0}>
            {t('wrapped.intro.kicker')}
          </Line>
          <Big color={g.ink}>{w.year}</Big>
          <Line color={g.ink} size="title">
            {t('wrapped.intro.species', { count: w.species })}
          </Line>
          <Line color={g.soft} delay={600}>
            {t('wrapped.intro.detail', { sightings: w.sightings, days: w.days, count: w.days })}
          </Line>
          <Line color={g.soft} delay={800}>
            {t('wrapped.intro.first', {
              name: name(c, w.firstBird.speciesId).primary,
              date: formatDay(w.firstBird.at, c.locale),
            })}
          </Line>
        </View>
      );
    case 'lifers': {
      const first = w.lifers[0];
      const last = w.lifers[w.lifers.length - 1];
      return (
        <View style={styles.body}>
          <Big color={g.ink}>{w.lifers.length}</Big>
          <Line color={g.ink} size="title">
            {t('wrapped.lifers.title', { count: w.lifers.length })}
          </Line>
          {first && (
            <Line color={g.soft} delay={600}>
              {t('wrapped.lifers.first', {
                name: name(c, first.speciesId).primary,
                date: formatDay(first.at, c.locale),
              })}
            </Line>
          )}
          {last && last !== first && (
            <Line color={g.soft} delay={800}>
              {t('wrapped.lifers.last', {
                name: name(c, last.speciesId).primary,
                date: formatDay(last.at, c.locale),
              })}
            </Line>
          )}
        </View>
      );
    }
    case 'rarest': {
      const r = w.rarest;
      if (!r) return null;
      const n = name(c, r.speciesId);
      const img = c.rarestImage;
      return (
        <View style={styles.body}>
          <Line color={g.soft} delay={0}>
            {t('wrapped.rarest.kicker', { year: w.year })}
          </Line>
          {img && (
            <Animated.View entering={FadeIn.duration(600)} style={styles.plateWrap}>
              <Image
                source={{ uri: img.url }}
                style={styles.plate}
                contentFit="cover"
                accessibilityIgnoresInvertColors
              />
              {img.isAi && (
                <View style={[styles.aiBadge, { backgroundColor: GROUND.heron.bg }]}>
                  <Text variant="caption" style={{ color: GROUND.heron.ink }}>
                    {t('species.aiBadge')}
                  </Text>
                </View>
              )}
              <Text variant="caption" style={[styles.center, { color: g.soft }]}>
                {t('species.photoBy', {
                  author: img.author ?? t('common.notAvailable'),
                  license: img.license,
                })}
              </Text>
            </Animated.View>
          )}
          <Line color={g.ink} size="title" delay={400}>
            {n.primary}
          </Line>
          {n.latin !== '' && (
            <Animated.View entering={FadeIn.delay(500).duration(500)}>
              <Text variant="latin" style={[styles.center, { color: g.soft }]}>
                {n.latin}
              </Text>
            </Animated.View>
          )}
          <Line color={g.ink} delay={700}>
            {t('rarity.scoreWhy', {
              score: r.rarity.score,
              why: whyLine(r.rarity, c.country(r.countryId), c.country(r.rarity.homeId), t),
            })}
          </Line>
        </View>
      );
    }
    case 'months': {
      const max = Math.max(1, ...w.months);
      const short = t('monthsShort', { returnObjects: true }) as string[];
      const full = t('months', { returnObjects: true }) as string[];
      return (
        <View style={styles.body}>
          <Line color={g.soft} delay={0}>
            {t('wrapped.months.kicker')}
          </Line>
          {w.bestMonth != null && (
            <Line color={g.ink} size="title" delay={100}>
              {t('wrapped.months.best', { month: full[w.bestMonth], count: w.months[w.bestMonth] })}
            </Line>
          )}
          <View
            style={styles.bars}
            accessible
            accessibilityLabel={w.months.map((m, i) => `${full[i]} ${m}`).join(', ')}
          >
            {w.months.map((m, i) => (
              <View key={i} style={styles.barCol}>
                <View style={styles.barSlot}>
                  <Animated.View
                    entering={FadeInDown.delay(200 + i * 40).duration(400)}
                    style={[
                      styles.bar,
                      {
                        height: `${(m / max) * 100}%`,
                        backgroundColor: i === w.bestMonth ? GROUND.loriot.bg : g.ink,
                      },
                    ]}
                  />
                </View>
                <Text variant="caption" style={{ color: g.soft }}>
                  {short[i]}
                </Text>
              </View>
            ))}
          </View>
          {w.bestDay && (
            <Line color={g.ink} delay={900}>
              {t('wrapped.months.bestDay', {
                date: formatDay(w.bestDay.date, c.locale),
                count: w.bestDay.species,
              })}
            </Line>
          )}
        </View>
      );
    }
    case 'mostSeen': {
      const m = w.mostSeen;
      if (!m) return null;
      return (
        <View style={styles.body}>
          <Line color={g.soft} delay={0}>
            {t('wrapped.mostSeen.kicker')}
          </Line>
          <Line color={g.ink} size="title" delay={100}>
            {name(c, m.speciesId).primary}
          </Line>
          <Big color={g.ink}>{m.count}</Big>
          <Line color={g.soft} delay={600}>
            {t('wrapped.mostSeen.times', { count: m.count })}
          </Line>
        </View>
      );
    }
    case 'family': {
      const f = w.topFamily;
      if (!f) return null;
      // Only the English common names of families come with an open source (AviList).
      const common = c.lang === 'en' ? c.taxon(f.speciesId)?.familyEn : null;
      return (
        <View style={styles.body}>
          <Line color={g.soft} delay={0}>
            {t('wrapped.family.kicker')}
          </Line>
          {common && (
            <Line color={g.ink} size="title" delay={100}>
              {common}
            </Line>
          )}
          <Animated.View entering={FadeIn.delay(200).duration(500)}>
            <Text
              variant={common ? 'latin' : 'title'}
              style={[styles.center, { color: common ? g.soft : g.ink }]}
            >
              {f.familySci}
            </Text>
          </Animated.View>
          <Big color={g.ink}>{f.species}</Big>
          <Line color={g.soft} delay={600}>
            {t('wrapped.family.species', { count: f.species })}
          </Line>
        </View>
      );
    }
    case 'places':
      return (
        <View style={styles.body}>
          <Big color={g.ink}>{w.countries}</Big>
          <Line color={g.ink} size="title">
            {t('wrapped.places.countries', { count: w.countries })}
          </Line>
          {w.topCountry && (
            <Line color={g.soft} delay={600}>
              {t('wrapped.places.top', {
                country: c.country(w.topCountry.countryId) ?? w.topCountry.countryId,
                count: w.topCountry.species,
              })}
            </Line>
          )}
        </View>
      );
    case 'badges':
      return (
        <View style={styles.body}>
          <Big color={g.ink}>{w.badges.length}</Big>
          <Line color={g.ink} size="title">
            {t('wrapped.badges.title', { count: w.badges.length })}
          </Line>
          {w.badges.slice(0, 6).map((b, i) => (
            <Line key={b.id} color={g.soft} delay={600 + i * 100}>
              {t(`badges.items.${b.id}.name`, { count: b.target })}
            </Line>
          ))}
          {w.badges.length > 6 && (
            <Line color={g.soft} delay={1300}>
              {t('wrapped.badges.more', { count: w.badges.length - 6 })}
            </Line>
          )}
        </View>
      );
    case 'card':
      return null; // rendered by SummaryCard, which is captured for sharing
  }
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: space.m,
    paddingHorizontal: space.l,
  },
  big: {
    fontFamily: fonts.heavy,
    fontSize: 96,
    lineHeight: 104,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  center: { textAlign: 'center' },
  plateWrap: { width: '100%', maxWidth: 420, gap: space.xs },
  plate: { width: '100%', aspectRatio: 4 / 3, borderRadius: 22 },
  aiBadge: {
    position: 'absolute',
    top: space.s,
    left: space.s,
    paddingHorizontal: space.s,
    borderRadius: 4,
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    height: 180,
    width: '100%',
    maxWidth: 420,
  },
  barCol: { flex: 1, alignItems: 'center', gap: space.xs, height: '100%' },
  barSlot: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 3, minHeight: 2 },
});
