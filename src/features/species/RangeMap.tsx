import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useColorScheme, View } from 'react-native';

import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space } from '@/ui/tokens';

const base = (dark: boolean) =>
  `https://tile.gbif.org/3857/omt/0/0/0@2x.png?style=gbif-${dark ? 'dark' : 'light'}`;
const records = (key: string) =>
  'https://api.gbif.org/v2/map/occurrence/density/0/0/0@2x.png?srs=EPSG:3857&bin=hex&hexPerTile=70' +
  `&style=classic.poly&occurrenceStatus=PRESENT&year=2000,${new Date().getFullYear()}&taxonKey=${key}`;

/** Where the species has been recorded: GBIF's own world map, online only. */
export function RangeMap({ gbifKey, name }: { gbifKey: string; name: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const dark = useColorScheme() === 'dark';
  const [failed, setFailed] = useState(false);

  return (
    <View style={styles.root}>
      <Text weight="medium">{t('species.range.title')}</Text>
      {failed ? (
        <Text variant="secondary">{t('species.range.offline')}</Text>
      ) : (
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('species.range.a11y', { name })}
          style={[styles.map, { borderColor: theme.hairline }]}
        >
          {[base(dark), records(gbifKey)].map((uri) => (
            <Image
              key={uri}
              source={{ uri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              onError={() => setFailed(true)}
            />
          ))}
        </View>
      )}
      <Text variant="caption">{t('species.range.source')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s },
  map: {
    width: '100%',
    maxWidth: 512,
    // The square world tile, less the empty Arctic and Antarctic edges.
    aspectRatio: 1.35,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
