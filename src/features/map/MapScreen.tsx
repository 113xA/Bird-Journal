import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { isDated } from '@/domain/lifelist/lifelist';
import { bounds, sightingPoints } from '@/domain/map/features';
import { useRegionNames } from '@/features/places/useRegionNames';
import { useLifeList } from '@/features/journal/useLifeList';
import { displayNames } from '@/features/species/names';
import { useTaxa } from '@/features/species/useTaxa';
import { Chip } from '@/ui/Chip';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';

import { SightingsMap } from './SightingsMap';

/** Map tab: every sighting with a position, clustered, filtered by year and species. */
export function MapScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'fr';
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

  const aside = (
    <>
      <Text variant="secondary" accessibilityLiveRegion="polite">
        {t('map.count', { count: points.features.length })}
      </Text>
      {speciesId && (
        <Chips>
          <Chip
            label={t('map.speciesFilter', { name: speciesName })}
            selected
            onPress={() => router.setParams({ species: undefined })}
            accessibilityLabel={t('map.clearSpecies', { name: speciesName })}
          />
        </Chips>
      )}
      <Chips>
        <Chip label={t('map.allYears')} selected={year == null} onPress={() => setYear(null)} />
        {years.map((y) => (
          <Chip key={y} label={String(y)} selected={year === y} onPress={() => setYear(y)} />
        ))}
      </Chips>
      {countries.length > 1 && (
        <Chips>
          <Chip
            label={t('map.allCountries')}
            selected={countryId == null}
            onPress={() => setPicked(null)}
          />
          {countries.map((c) => (
            <Chip
              key={c.id}
              label={c.name}
              selected={countryId === c.id}
              onPress={() => setPicked(c.id)}
            />
          ))}
        </Chips>
      )}
    </>
  );

  return (
    <Page title={t('tabs.map')} kind="whole" aside={aside}>
      <View style={styles.map}>
        <SightingsMap
          points={points}
          frame={frame}
          onOpenSighting={(sp) => router.push(`/species/${sp}`)}
          accessibilityLabel={t('map.a11y', { count: points.features.length })}
        />
      </View>
    </Page>
  );
}

/** Filters: over several lines in a window, in one line that scrolls on a phone. */
function Chips({ children }: { children: ReactNode }) {
  if (Platform.OS === 'web') return <View style={styles.wrap}>{children}</View>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.line}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.l },
  line: { gap: 6, alignItems: 'center' },
  // The corners follow the window around it.
  map: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: Platform.OS === 'web' ? 38 : 0,
  },
});
