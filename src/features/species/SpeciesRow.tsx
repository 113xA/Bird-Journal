import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { radius, space } from '@/ui/tokens';

import { takeOff } from './flight';
import { Thumb } from './Thumb';
import { Pressable } from '@/ui/touch';

interface Props {
  /** Whose photo is shown, and whose page opens. */
  speciesId: string;
  name: string;
  latin?: string;
  /** Under the names. */
  note?: ReactNode;
  /** At the end of the row. */
  end?: ReactNode;
  /** At the start, before the photo. */
  start?: ReactNode;
  /** Instead of opening the page of the bird. */
  onPress?: () => void;
  role?: 'button' | 'link';
  accessibilityLabel?: string;
}

/** One bird in a list: its photo, its names, and what this list says about it. */
export function SpeciesRow(p: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole={p.role ?? 'button'}
      accessibilityLabel={p.accessibilityLabel}
      onPress={(e) => {
        if (p.onPress) return p.onPress();
        takeOff(p.speciesId, e.currentTarget);
        router.push(`/species/${p.speciesId}`);
      }}
      style={(s) => [
        styles.row,
        (s.pressed || ('hovered' in s && s.hovered === true)) && { backgroundColor: theme.well },
      ]}
    >
      {p.start}
      <Thumb taxonId={p.speciesId} />
      <View style={styles.text}>
        <Text weight="medium">{p.name}</Text>
        {p.latin != null && (
          <Text variant="latin" tone="secondary">
            {p.latin}
          </Text>
        )}
        {p.note}
      </View>
      {p.end}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The photo stands on the text edge of the page; the row reaches a little beyond it.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    marginHorizontal: -10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.card,
  },
  text: { flex: 1, gap: 1 },
});
