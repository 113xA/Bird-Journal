import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useJournal } from '@/db/DataProvider';
import { isDated, lifeList } from '@/domain/lifelist/lifelist';
import type { Lang } from '@/i18n';
import { activeSites } from '@/features/journal/repo';
import { toSighting, useLifeList } from '@/features/journal/useLifeList';
import { formatDay } from '@/features/places/formatDay';
import { displayNames } from '@/features/species/names';
import { Thumb } from '@/features/species/Thumb';
import { MIN_BOTTOM } from '@/ui/bottomInset';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { minTouchTarget, space } from '@/ui/tokens';

/** One of the user's sites: the species seen there, newest addition first, with a year filter. */
export function SiteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const journal = useJournal();
  const { data: sites } = useLiveQuery(activeSites(journal));
  const site = sites.find((s) => s.id === id);
  const { observations, taxa } = useLifeList();
  const [year, setYear] = useState<string | null>(null);

  const here = useMemo(() => observations.filter((o) => o.siteId === id), [observations, id]);
  const years = [...new Set(here.filter(isDated).map((o) => o.observedAt.slice(0, 4)))]
    .sort()
    .reverse();
  const list = useMemo(
    () =>
      lifeList(here.filter((o) => !year || o.observedAt.startsWith(year)).map(toSighting), (x) =>
        taxa.get(x),
      ).reverse(),
    [here, year, taxa],
  );

  return (
    <SafeAreaView style={styles.root} edges={{ bottom: 'maximum' }}>
      <Stack.Screen options={{ title: site?.name ?? '' }} />
      <FlatList
        data={list}
        keyExtractor={(e) => e.speciesId}
        ItemSeparatorComponent={Hairline}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text>{t('journal.speciesCount', { count: list.length })}</Text>
            {years.length > 0 && (
              <Pressable
                accessibilityRole="button"
                style={styles.year}
                onPress={() => {
                  const all = [null, ...years];
                  setYear(all[(all.indexOf(year) + 1) % all.length] ?? null);
                }}
              >
                <Text tone="action">{year ?? t('places.allTime')}</Text>
              </Pressable>
            )}
          </View>
        }
        renderItem={({ item }) => {
          const taxon = taxa.get(item.speciesId);
          const names = taxon ? displayNames(taxon, lang) : null;
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/species/${item.speciesId}`)}
              style={styles.row}
            >
              <Thumb taxonId={item.speciesId} />
              <View style={styles.text}>
                <Text weight="medium">{names?.primary ?? item.speciesId}</Text>
                <Text variant="latin" tone="secondary">
                  {names?.latin}
                </Text>
                <Text variant="caption">{formatDay(item.first.observedAt, lang)}</Text>
              </View>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingBottom: MIN_BOTTOM },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.m,
  },
  year: { minHeight: minTouchTarget, justifyContent: 'center', paddingLeft: space.m },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m },
  text: { flex: 1 },
});
