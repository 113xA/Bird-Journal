import { useLiveQuery } from '@/db/useLiveQuery';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useJournal } from '@/db/DataProvider';
import { activeSites, type Observation, photosOf } from '@/features/journal/repo';
import { PhotoStrip } from '@/features/photos/PhotoStrip';
import { formatDay } from '@/features/places/formatDay';
import { useRegionNames } from '@/features/places/useRegionNames';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { minTouchTarget, space } from '@/ui/tokens';
import { Pressable } from '@/ui/touch';

const SHOWN = 5;

/** The user's own photos and sightings of a species, newest first; each opens its sighting. */
export function MySightings({ sightings }: { sightings: Observation[] }) {
  const { t, i18n } = useTranslation();
  const journal = useJournal();
  const [all, setAll] = useState(false);
  const ids = sightings.map((o) => o.id);
  const { data: photos } = useLiveQuery(photosOf(journal, ids), [ids.join(',')]);
  const { data: sites } = useLiveQuery(activeSites(journal));
  const placeId = (o: Observation) => o.admin1Id ?? o.countryId;
  const regions = useRegionNames(sightings.flatMap((o) => placeId(o) ?? []));
  const place = (o: Observation) =>
    sites.find((s) => s.id === o.siteId)?.name ?? regions.get(placeId(o) ?? '');

  return (
    <View style={styles.root}>
      {photos.length > 0 && (
        <>
          <Text weight="medium">{t('photos.mine')}</Text>
          <PhotoStrip
            photos={photos.map((p) => ({
              id: p.id,
              uri: p.uri,
              width: p.width ?? 1,
              height: p.height ?? 1,
            }))}
          />
        </>
      )}
      <View>
        {(all ? sightings : sightings.slice(0, SHOWN)).map((o, i) => {
          const date = formatDay(o.observedAt, i18n.language);
          return (
            <View key={o.id}>
              {i > 0 && <Hairline />}
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t('species.openSighting', { date })}
                onPress={() => router.push(`/sighting/${o.id}`)}
                style={styles.row}
              >
                <Text tone="action">{date}</Text>
                <Text variant="secondary" style={styles.place}>
                  {place(o)}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      {!all && sightings.length > SHOWN && (
        <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={styles.row}>
          <Text tone="action" weight="medium">
            {t('species.allSightings')}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s },
  row: { minHeight: minTouchTarget, flexDirection: 'row', alignItems: 'center', gap: space.m },
  place: { flex: 1, textAlign: 'right' },
});
