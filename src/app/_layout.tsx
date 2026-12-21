import '@/i18n';

import {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_500Medium,
  AtkinsonHyperlegibleNext_700Bold,
} from '@expo-google-fonts/atkinson-hyperlegible-next';
import { Newsreader_400Regular_Italic } from '@expo-google-fonts/newsreader';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { DataProvider } from '@/db/DataProvider';
import { useTheme } from '@/ui/theme';

export default function RootLayout() {
  const theme = useTheme();
  const { t } = useTranslation();
  const [fontsLoaded, fontError] = useFonts({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_500Medium,
    AtkinsonHyperlegibleNext_700Bold,
    Newsreader_400Regular_Italic,
  });
  // A font that fails to load (e.g. web FontFaceObserver timeout) falls back to the system font.
  if (!fontsLoaded && !fontError) return null;

  return (
    <DataProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.surface },
          headerStyle: { backgroundColor: theme.surface },
          headerTintColor: theme.action,
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add" options={{ presentation: 'modal' }} />
        <Stack.Screen name="species/[id]" options={{ headerShown: true, title: '' }} />
        <Stack.Screen name="region/[id]" options={{ headerShown: true, title: '' }} />
        <Stack.Screen name="site/[id]" options={{ headerShown: true, title: '' }} />
        <Stack.Screen
          name="sighting/[id]"
          options={{ headerShown: true, title: t('sighting.title') }}
        />
        <Stack.Screen
          name="wrapped/[year]"
          options={{ presentation: 'fullScreenModal', animation: 'fade' }}
        />
        <Stack.Screen name="sources" options={{ headerShown: true, title: t('common.sources') }} />
        <Stack.Screen name="import" options={{ headerShown: true, title: t('exchange.title') }} />
        <Stack.Screen name="settings" options={{ headerShown: true, title: t('settings.title') }} />
      </Stack>
    </DataProvider>
  );
}
