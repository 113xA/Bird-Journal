import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';

/** The bird-ring band carrying a life-list number. Loriot when the species is new. */
export function Ring({ label, isNew = false }: { label: string; isNew?: boolean }) {
  const theme = useTheme();
  return (
    <View
      accessibilityLabel={label}
      style={[
        styles.ring,
        { borderColor: isNew ? theme.lifer : theme.secondary },
        isNew && { backgroundColor: theme.lifer },
      ]}
    >
      <Text variant="caption" weight="medium" tone={isNew ? 'ink' : 'secondary'} style={styles.num}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
    alignSelf: 'flex-start',
  },
  num: { fontVariant: ['tabular-nums'] },
});
