import { type ComponentRef, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { fonts } from '@/ui/theme';
import { palette, space } from '@/ui/tokens';

import type { SlideContext } from './Slides';

/**
 * The shareable card: text and colour only. No third-party photo, so the image needs no
 * credit line and stays clear of licence terms (CC BY-SA, NC) when posted elsewhere.
 */
export function SummaryCard({
  c,
  viewRef,
}: {
  c: SlideContext;
  viewRef: Ref<ComponentRef<typeof View>>;
}) {
  const { w, t } = c;
  const rarest = w.rarest ? c.taxon(w.rarest.speciesId) : undefined;
  const rarestName = rarest
    ? ((c.lang === 'fr' ? rarest.nameFr : rarest.nameEn) ?? rarest.sci)
    : null;
  const top = w.topCountry ? c.country(w.topCountry.countryId) : undefined;
  const rows: [string, string][] = [
    [t('wrapped.card.species', { count: w.species }), String(w.species)],
    [t('wrapped.card.lifers', { count: w.lifers.length }), String(w.lifers.length)],
    [t('wrapped.card.days', { count: w.days }), String(w.days)],
    [t('wrapped.card.countries', { count: w.countries }), String(w.countries)],
  ];
  return (
    <View ref={viewRef} collapsable={false} style={styles.card}>
      <Text weight="medium" style={styles.kicker}>
        {t('wrapped.card.kicker')}
      </Text>
      <Text weight="bold" style={styles.year}>
        {w.year}
      </Text>
      <View style={styles.grid}>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.cell}>
            <Text weight="bold" style={styles.value}>
              {value}
            </Text>
            <Text style={styles.label}>{label}</Text>
          </View>
        ))}
      </View>
      {rarestName && w.rarest && (
        <View style={styles.rarest}>
          <Text style={styles.label}>{t('wrapped.card.rarest')}</Text>
          <Text weight="bold" style={styles.rarestName}>
            {rarestName}
          </Text>
          <Text style={styles.label}>{t('rarity.score', { score: w.rarest.rarity.score })}</Text>
        </View>
      )}
      {top && (
        <Text style={styles.label}>
          {t('wrapped.card.topCountry', { country: top, count: w.topCountry?.species ?? 0 })}
        </Text>
      )}
      <View style={styles.footer}>
        <View style={styles.ring} />
        <Text weight="medium" style={styles.brand}>
          Bird Journal
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 400,
    aspectRatio: 4 / 5,
    backgroundColor: palette.night,
    padding: space.l,
    gap: space.m,
    borderRadius: 24,
    overflow: 'hidden',
  },
  kicker: { color: palette.mist, fontSize: 15 },
  year: {
    color: palette.paper,
    fontFamily: fonts.heavy,
    fontSize: 72,
    lineHeight: 76,
    fontVariant: ['tabular-nums'],
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.m },
  cell: { width: '50%' },
  value: {
    color: palette.paper,
    fontFamily: fonts.heavy,
    fontSize: 34,
    lineHeight: 40,
    fontVariant: ['tabular-nums'],
  },
  label: { color: palette.mist, fontSize: 15 },
  rarest: { gap: 2 },
  rarestName: { color: palette.paper, fontFamily: fonts.heavy, fontSize: 22, lineHeight: 28 },
  footer: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: space.s },
  ring: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: palette.loriot },
  brand: { color: palette.paper, fontSize: 15 },
});
