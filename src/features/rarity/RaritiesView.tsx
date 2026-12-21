import { router } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import type { RareSpecies } from '@/domain/rarity/rarity';
import { formatDay } from '@/features/places/formatDay';
import { useRegionNames } from '@/features/places/useRegionNames';
import { displayNames } from '@/features/species/names';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { minTouchTarget, space } from '@/ui/tokens';

import { useRarity } from './useRarity';
import { whyLine } from './why';

/** Bilan > Raretés: species ranked by their rarest sighting. */
export function RaritiesView({ header }: { header: ReactNode }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'fr';
  const { rare, lookup, loading } = useRarity();
  const placeIds = useMemo(
    () => rare.flatMap((r) => [r.sighting.countryId, r.rarity.homeId].flatMap((p) => p ?? [])),
    [rare],
  );
  const places = useRegionNames(placeIds);
  const [explain, setExplain] = useState(false);

  const top = (
    <View style={styles.top}>
      {header}
      <Text variant="secondary">{t('rarity.intro')}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: explain }}
        onPress={() => setExplain((e) => !e)}
        style={styles.link}
      >
        <Text tone="action" weight="medium">
          {t('rarity.how')}
        </Text>
      </Pressable>
      {explain && (
        <View style={styles.explain}>
          <Text variant="secondary">{t('rarity.formula')}</Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/sources')}
            style={styles.link}
          >
            <Text tone="action" weight="medium">
              {t('common.sources')}
            </Text>
          </Pressable>
        </View>
      )}
      {!loading && rare.length === 0 && <Text>{t('rarity.empty')}</Text>}
    </View>
  );

  const row = ({ item }: { item: RareSpecies }) => {
    const taxon = lookup(item.speciesId);
    const name = taxon ? displayNames(taxon, lang).primary : item.speciesId;
    const country = places.get(item.sighting.countryId ?? '');
    const why = whyLine(item.rarity, country, places.get(item.rarity.homeId ?? ''), t);
    const when = formatDay(item.sighting.observedAt, i18n.language);
    return (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('rarity.rowA11y', { name, score: item.rarity.score, why, when })}
        onPress={() => router.push(`/species/${item.speciesId}`)}
        style={styles.row}
      >
        <View style={styles.flex}>
          <Text weight="medium">{name}</Text>
          <Text variant="secondary">{why}</Text>
          <Text variant="caption">{country ? `${when}, ${country}` : when}</Text>
        </View>
        <Text variant="title" style={styles.score}>
          {item.rarity.score}
        </Text>
      </Pressable>
    );
  };

  return (
    <FlatList
      data={rare}
      keyExtractor={(r) => r.speciesId}
      renderItem={row}
      ListHeaderComponent={top}
      ItemSeparatorComponent={Hairline}
      contentContainerStyle={styles.content}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, width: '100%', maxWidth: 640, alignSelf: 'center' },
  top: { gap: space.s, paddingBottom: space.m },
  link: { minHeight: minTouchTarget, justifyContent: 'center', alignSelf: 'flex-start' },
  explain: { gap: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingVertical: space.s,
    minHeight: minTouchTarget,
  },
  flex: { flex: 1, gap: 2 },
  score: { fontVariant: ['tabular-nums'], minWidth: 48, textAlign: 'right' },
});
