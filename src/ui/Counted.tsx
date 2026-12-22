import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { BigNumber } from './BigNumber';
import { Text } from './Text';

/** The big number of a page and what it counts: under it in a window, beside it on a phone. */
export function Counted({ value, unit, label }: { value: number; unit: string; label: string }) {
  const { width } = useWindowDimensions();
  return (
    <View accessible accessibilityLabel={label} style={width <= 860 && styles.line}>
      <BigNumber value={value} />
      <Text variant="secondary">{unit}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
});
