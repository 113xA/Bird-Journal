import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { ListedBird } from '@/domain/catalog/birdList';
import { Thumb } from '@/features/species/Thumb';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';
import { Pressable } from '@/ui/touch';

/** Fixed, so the list can skip measuring its 11,000 rows. */
export const ROW_HEIGHT = 96;

interface Props {
  bird: ListedBird;
  name: string;
  level: string;
  /** Name of the nearest country where the bird lives, when it is not here. */
  home: string | null;
  km: string | null;
  /** Sightings of the bird. */
  times: number;
  onOpen: (bird: ListedBird) => void;
  onTick: (bird: ListedBird) => void;
}

function BirdLineView({ bird, name, level, home, km, times, onOpen, onTick }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const seen = times > 0;
  const label =
    times === 0
      ? t('birds.tick', { name })
      : times === 1
        ? t('birds.untick', { name })
        : t('birds.seenCount', { name, count: times });

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onOpen(bird)}
      style={[styles.row, { borderColor: theme.hairline }]}
    >
      <View style={[styles.thumb, !seen && styles.faded]}>
        <Thumb taxonId={bird.id} />
      </View>
      <View style={styles.words}>
        <Text weight="medium" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="latin" tone="secondary" numberOfLines={1}>
          {bird.sci}
        </Text>
        <Text variant="caption" numberOfLines={1}>
          {level}
        </Text>
        {home && (
          <Text variant="caption" numberOfLines={1}>
            {km ? t('birds.away', { home, km }) : t('birds.nextDoor', { home })}
          </Text>
        )}
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: seen }}
        accessibilityLabel={label}
        onPress={() => onTick(bird)}
        style={styles.tickTarget}
      >
        <View
          style={[
            styles.tick,
            { borderColor: seen ? theme.action : theme.secondary },
            seen && { backgroundColor: theme.action },
          ]}
        >
          {seen && (
            <Text tone="onAction" weight="bold">
              ✓
            </Text>
          )}
        </View>
      </Pressable>
    </Pressable>
  );
}

/** One bird of the list. Memoised: the list is long and most rows do not change when one is ticked. */
export const BirdLine = memo(BirdLineView);

const styles = StyleSheet.create({
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingHorizontal: space.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  thumb: { opacity: 1 },
  faded: { opacity: 0.45 },
  words: { flex: 1 },
  tickTarget: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
