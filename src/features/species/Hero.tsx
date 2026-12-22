import { Image } from 'expo-image';
import { type ComponentRef, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Media } from '@/db/reference/types';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space } from '@/ui/tokens';

import { land } from './flight';
import { Pressable } from '@/ui/touch';

const WEB = Platform.OS === 'web';

/** The photo of the bird, as large as the window allows. Credit and license are always visible. */
export function Hero({ taxonId, media }: { taxonId: string; media: Media | undefined }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const spot = useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(() => land(taxonId, spot.current), [taxonId]);
  const size = WEB ? styles.fill : { height: Math.min(height * 0.5, width * 0.8) };
  if (!media) {
    return (
      <View style={[styles.photo, size, styles.empty, { backgroundColor: theme.well }]}>
        <Text variant="secondary">{t('common.notAvailable')}</Text>
      </View>
    );
  }
  return (
    <View style={WEB && styles.fill}>
      <View ref={spot} style={[styles.photo, size]}>
        <Image
          source={{ uri: media.url }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
        />
      </View>
      {media.isAi && (
        <View style={[styles.aiBadge, { backgroundColor: theme.surface }]}>
          <Text variant="caption" tone="ink">
            {t('species.aiBadge')}
          </Text>
        </View>
      )}
      <Pressable
        onPress={() => Linking.openURL(media.sourceUrl)}
        accessibilityRole="link"
        style={styles.credit}
      >
        <Text variant="caption">
          {t('species.photoBy', {
            author: media.author ?? t('common.notAvailable'),
            license: media.license,
          })}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 200 },
  photo: { overflow: 'hidden', borderRadius: 34 },
  empty: { alignItems: 'center', justifyContent: 'center' },
  aiBadge: {
    position: 'absolute',
    bottom: 40,
    right: space.m,
    paddingHorizontal: space.s,
    borderRadius: 10,
  },
  credit: { paddingHorizontal: space.m, paddingTop: 6, minHeight: 32, justifyContent: 'center' },
});
