import '@/i18n';

import {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_600SemiBold,
  AtkinsonHyperlegibleNext_800ExtraBold,
} from '@expo-google-fonts/atkinson-hyperlegible-next';
import { Newsreader_400Regular_Italic } from '@expo-google-fonts/newsreader';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { DataProvider } from '@/db/DataProvider';
import { Shell } from '@/shell/Shell';
import { useTheme } from '@/ui/theme';

export default function RootLayout() {
  const theme = useTheme();
  const { t } = useTranslation();
  const [fontsLoaded, fontError] = useFonts({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_600SemiBold,
    AtkinsonHyperlegibleNext_800ExtraBold,
    Newsreader_400Regular_Italic,
  });
  // A font that fails to load (e.g. web FontFaceObserver timeout) falls back to the system font.
  if (!fontsLoaded && !fontError) return null;

  // On the web each page is a window with its own way back.
  const headerShown = Platform.OS !== 'web';
  return (
    <DataProvider>
      <Shell>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: headerShown ? theme.surface : 'transparent' },
            headerStyle: { backgroundColor: theme.surface },
            headerTintColor: theme.action,
            headerShadowVisible: false,
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add" options={{ presentation: 'modal' }} />
          <Stack.Screen name="species/[id]" options={{ headerShown, title: '' }} />
          <Stack.Screen name="region/[id]" options={{ headerShown, title: '' }} />
          <Stack.Screen name="site/[id]" options={{ headerShown, title: '' }} />
          <Stack.Screen
            name="sighting/[id]"
            options={{ headerShown, title: t('sighting.title') }}
          />
          <Stack.Screen
            name="wrapped/[year]"
            options={{ presentation: 'fullScreenModal', animation: 'fade' }}
          />
          <Stack.Screen name="sources" options={{ headerShown, title: t('common.sources') }} />
          <Stack.Screen name="import" options={{ headerShown, title: t('exchange.title') }} />
          <Stack.Screen name="settings" options={{ headerShown, title: t('settings.title') }} />
        </Stack>
      </Shell>
    </DataProvider>
  );
}
