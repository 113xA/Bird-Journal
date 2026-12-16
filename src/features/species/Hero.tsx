import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Media } from '@/db/reference/types';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';

/** The plate: full-width image, no frame. Credit and license always visible under it. */
export function Hero({ media }: { media: Media | undefined }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const h = Math.min(height * 0.5, width * 0.8);
  if (!media) {
    return (
      <View style={[styles.empty, { height: h * 0.5, backgroundColor: theme.hairline }]}>
        <Text variant="secondary">{t('common.notAvailable')}</Text>
      </View>
    );
  }
  return (
    <View>
      <Image
        source={{ uri: media.url }}
        style={{ width, height: h }}
        contentFit="cover"
        transition={150}
      />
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
  empty: { alignItems: 'center', justifyContent: 'center', opacity: 0.4 },
  aiBadge: {
    position: 'absolute',
    top: space.s,
    left: space.s,
    paddingHorizontal: space.s,
    borderRadius: 4,
  },
  credit: {
    paddingHorizontal: space.m,
    paddingTop: space.xs,
    minHeight: minTouchTarget,
    justifyContent: 'center',
  },
});
