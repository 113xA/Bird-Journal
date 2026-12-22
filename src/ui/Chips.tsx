import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { space } from './tokens';

/** Chips side by side: over as many lines as they need, or on a phone one row to swipe. */
export function Chips({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  if (width > 860) return <View style={styles.lines}>{children}</View>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.row}
      contentContainerStyle={styles.inner}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  lines: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.l },
  // To the edge of the window, past the space beside the text.
  row: { flexGrow: 0, marginHorizontal: -space.m, marginTop: space.s },
  inner: { gap: 6, paddingHorizontal: space.m },
});
