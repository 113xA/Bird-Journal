import { Children, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from './tokens';

/** Sections in two columns where there is room, one under the other where there is not. */
export function Columns({ children }: { children: ReactNode }) {
  const all = Children.toArray(children);
  return (
    <View style={styles.row}>
      {[0, 1].map((side) => (
        <View key={side} style={styles.column}>
          {all.filter((_, i) => i % 2 === side)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 48, rowGap: space.xl },
  column: { flexGrow: 1, flexShrink: 1, flexBasis: 300, gap: space.xl },
});
