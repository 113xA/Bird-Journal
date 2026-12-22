import { Platform, StyleSheet } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { minTouchTarget, space } from './tokens';
import { Pressable } from '@/ui/touch';

interface Props {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  /** A link leads to another page. */
  role?: 'button' | 'link';
}

export function Button({
  label,
  onPress,
  primary = false,
  disabled = false,
  role = 'button',
}: Props) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityState={{ disabled }}
      style={[
        styles.btn,
        primary ? { backgroundColor: theme.ink } : { backgroundColor: theme.well },
        disabled && styles.disabled,
      ]}
    >
      <Text tone={primary ? 'onInk' : 'ink'} weight="bold">
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: minTouchTarget,
    borderRadius: minTouchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.l,
    paddingVertical: space.s,
    // As wide as its words on a computer, as wide as the page on a phone.
    alignSelf: Platform.OS === 'web' ? 'flex-start' : 'auto',
  },
  disabled: { opacity: 0.5 },
});
