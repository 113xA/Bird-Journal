import { StyleSheet, View } from 'react-native';

import { useTheme } from './theme';

export function Hairline() {
  const theme = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.hairline }} />;
}
