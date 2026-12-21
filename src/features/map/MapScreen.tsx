import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isDated } from '@/domain/lifelist/lifelist';
import { bounds, sightingPoints } from '@/domain/map/features';
import { useRegionNames } from '@/features/places/useRegionNames';
import { useLifeList } from '@/features/journal/useLifeList';
import { displayNames } from '@/features/species/names';
import { useTaxa } from '@/features/species/useTaxa';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';

import { SightingsMap } from './SightingsMap';

/** Map tab: every sighting with a position, clustered, filtered by year and species. */
export function MapScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'fr';
  const theme = useTheme();
  const params = useLocalSearchParams<{ species?: string }>();
  const speciesId = params.species ?? null;
  const [year, setYear] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const { observations, taxa, list } = useLifeList();

  const lookup = useMemo(() => (id: string) => taxa.get(id), [taxa]);
  const liferIds = useMemo(() => new Set(list.map((e) => e.first.id)), [list]);
  const countryIds = useMemo(
    () => [...new Set(observations.flatMap((o) => o.countryId ?? []))],
    [observations],
  );
  // A picked country whose last sighting was deleted no longer filters.
  const countryId = picked && countryIds.includes(picked) ? picked : null;
  const points = useMemo(
    () => sightingPoints(observations, lookup, { year, speciesId, countryId }, liferIds),
    [observations, lookup, year, speciesId, countryId, liferIds],
  );
  const frame = useMemo(() => bounds(points, 0.05), [points]);
  const years = useMemo(
    () =>
      [...new Set(observations.filter(isDated).map((o) => Number(o.observedAt.slice(0, 4))))].sort(
        (a, b) => b - a,
      ),
    [observations],
  );
  const countryNames = useRegionNames(countryIds);
  const countries = countryIds
    .map((id) => ({ id, name: countryNames.get(id) ?? id }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
  const speciesTaxa = useTaxa(speciesId ? [speciesId] : []);
  const speciesTaxon = speciesId ? speciesTaxa.get(speciesId) : undefined;
  const speciesName = speciesTaxon ? displayNames(speciesTaxon, lang).primary : speciesId;

  const chip = (
    label: string,
    selected: boolean,
    onPress: () => void,
    key: string,
    a11y?: string,
  ) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={a11y}
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: theme.hairline },
        selected && { backgroundColor: theme.action, borderColor: theme.action },
      ]}
    >
      <Text variant="secondary" tone={selected ? 'onAction' : 'ink'} weight="medium">
        {label}
      </Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.bar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {speciesId &&
            chip(
              t('map.speciesFilter', { name: speciesName }),
              true,
              () => router.setParams({ species: undefined }),
              'species',
              t('map.clearSpecies', { name: speciesName }),
            )}
          {chip(t('map.allYears'), year == null, () => setYear(null), 'all')}
          {years.map((y) => chip(String(y), year === y, () => setYear(y), String(y)))}
        </ScrollView>
        {countries.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {chip(t('map.allCountries'), countryId == null, () => setPicked(null), 'world')}
            {countries.map((c) =>
              chip(c.name, countryId === c.id, () => setPicked(c.id), `country-${c.id}`),
            )}
          </ScrollView>
        )}
        <Text variant="caption" accessibilityLiveRegion="polite">
          {t('map.count', { count: points.features.length })}
        </Text>
      </View>
      <View style={styles.map}>
        <SightingsMap
          points={points}
          frame={frame}
          onOpenSighting={(sp) => router.push(`/species/${sp}`)}
          accessibilityLabel={t('map.a11y', { count: points.features.length })}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: { paddingHorizontal: space.m, paddingBottom: space.s, gap: space.xs },
  chips: { gap: space.s, alignItems: 'center' },
  chip: {
    minHeight: minTouchTarget - 8,
    paddingHorizontal: space.m,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
  },
  map: { flex: 1, position: 'relative' },
});
