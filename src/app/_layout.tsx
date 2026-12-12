import { Stack } from 'expo-router';
import { useColorScheme } from 'react-native';

import { themes } from '@/ui/tokens';

export default function RootLayout() {
  const theme = themes[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.surface },
      }}
    />
  );
}
