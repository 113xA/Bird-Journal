import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { minTouchTarget } from './tokens';
import { Pressable } from '@/ui/touch';

interface Props<K extends string> {
  options: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  accessibilityLabel: string;
}

/** A group of choices, one at a time: the chosen one is lit. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: Props<K>) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.row, { backgroundColor: theme.well }]}
    >
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.key)}
            style={[styles.tab, selected && { backgroundColor: theme.lit }]}
          >
            <Text tone={selected ? 'ink' : 'secondary'} weight={selected ? 'medium' : 'regular'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignSelf: 'flex-start',
    gap: 2,
    padding: 3,
    borderRadius: minTouchTarget / 2 + 3,
  },
  tab: {
    minHeight: minTouchTarget - 6,
    justifyContent: 'center',
    paddingHorizontal: 15,
    borderRadius: minTouchTarget / 2,
  },
});
