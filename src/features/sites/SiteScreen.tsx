import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';

import { useJournal } from '@/db/DataProvider';
import { isDated, lifeList } from '@/domain/lifelist/lifelist';
import type { Lang } from '@/i18n';
import { activeSites } from '@/features/journal/repo';
import { toSighting, useLifeList } from '@/features/journal/useLifeList';
import { formatDay } from '@/features/places/formatDay';
import { displayNames } from '@/features/species/names';
import { SpeciesRow } from '@/features/species/SpeciesRow';
import { BigNumber } from '@/ui/BigNumber';
import { Chip } from '@/ui/Chip';
import { GUTTER, Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';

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

  const aside = (
    <>
      <View accessible accessibilityLabel={t('journal.speciesCount', { count: list.length })}>
        <BigNumber value={list.length} />
        <Text variant="secondary">{t('stats.unit.species', { count: list.length })}</Text>
      </View>
      {years.length > 0 && (
        <View style={styles.years}>
          {[null, ...years].map((y) => (
            <Chip
              key={y ?? 'all'}
              label={y ?? t('places.allTime')}
              selected={year === y}
              onPress={() => setYear(y)}
            />
          ))}
        </View>
      )}
    </>
  );
  return (
    <Page back title={site?.name ?? ''} kind="list" aside={aside}>
      <Stack.Screen options={{ title: site?.name ?? '' }} />
      <FlatList
        data={list}
        keyExtractor={(e) => e.speciesId}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const taxon = taxa.get(item.speciesId);
          const names = taxon ? displayNames(taxon, lang) : null;
          return (
            <SpeciesRow
              speciesId={item.speciesId}
              name={names?.primary ?? item.speciesId}
              latin={names?.latin}
              note={<Text variant="caption">{formatDay(item.first.observedAt, lang)}</Text>}
            />
          );
        }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  years: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.l },
  list: { paddingHorizontal: GUTTER, paddingTop: space.l, paddingBottom: space.xl },
});
