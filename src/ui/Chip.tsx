import { StyleSheet } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { minTouchTarget, space } from './tokens';
import { Pressable } from '@/ui/touch';

interface Props {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** `button` for a filter, `radio` for one answer of several. */
  role?: 'button' | 'radio';
  accessibilityLabel?: string;
}

/** One choice of several that may run over more than one line. */
export function Chip({ label, selected, onPress, role = 'button', accessibilityLabel }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { checked: selected, selected } : { selected }}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? theme.ink : theme.well }]}
    >
      <Text
        variant="secondary"
        weight={selected ? 'medium' : 'regular'}
        tone={selected ? 'onInk' : 'ink'}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: minTouchTarget - 6,
    paddingHorizontal: space.m,
    borderRadius: minTouchTarget / 2,
    justifyContent: 'center',
  },
});
