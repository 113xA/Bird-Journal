import { Pressable, StyleSheet } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { minTouchTarget, space } from './tokens';

interface Props {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}

export function Button({ label, onPress, primary = false, disabled = false }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={[
        styles.btn,
        primary
          ? { backgroundColor: theme.action }
          : { borderColor: theme.action, borderWidth: StyleSheet.hairlineWidth * 2 },
        disabled && styles.disabled,
      ]}
    >
      <Text tone={primary ? 'onAction' : 'action'} weight="bold">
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
    paddingHorizontal: space.m,
    paddingVertical: space.s,
  },
  disabled: { opacity: 0.5 },
});
