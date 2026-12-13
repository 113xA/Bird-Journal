import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';

/** Official IUCN Red List category colors; the code is always printed so color is not the only cue. */
const COLORS: Record<string, { bg: string; fg: string }> = {
  EX: { bg: '#000000', fg: '#FFFFFF' },
  EW: { bg: '#542344', fg: '#FFFFFF' },
  CR: { bg: '#D81E05', fg: '#FFFFFF' },
  EN: { bg: '#FC7F3F', fg: '#1E2528' },
  VU: { bg: '#F9E814', fg: '#1E2528' },
  NT: { bg: '#CCE226', fg: '#1E2528' },
  LC: { bg: '#60C659', fg: '#1E2528' },
  DD: { bg: '#D1D1C6', fg: '#1E2528' },
};

export function IucnBadge({ code, label }: { code: string; label: string }) {
  const c = COLORS[code] ?? COLORS.DD!;
  return (
    <View
      style={[styles.badge, { backgroundColor: c.bg }]}
      accessible
      accessibilityLabel={`${label} ${code}`}
    >
      <Text variant="caption" weight="bold" style={{ color: c.fg }}>
        {code}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: space.s, borderRadius: 4, alignSelf: 'flex-start' },
});
