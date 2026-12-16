import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { minTouchTarget, space } from './tokens';

interface Props<K extends string> {
  options: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  accessibilityLabel: string;
}

/** A row of mutually exclusive tabs: the chosen one is underlined in the action colour. */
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
      style={[styles.row, { borderColor: theme.hairline }]}
    >
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.key)}
            style={[styles.tab, selected && { borderColor: theme.action }]}
          >
            <Text tone={selected ? 'action' : 'secondary'} weight={selected ? 'bold' : 'medium'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.m, borderBottomWidth: StyleSheet.hairlineWidth },
  tab: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderColor: 'transparent',
    marginBottom: -StyleSheet.hairlineWidth,
  },
});
