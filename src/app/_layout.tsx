import '@/i18n';

import {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_600SemiBold,
  AtkinsonHyperlegibleNext_800ExtraBold,
} from '@expo-google-fonts/atkinson-hyperlegible-next';
import { Newsreader_400Regular_Italic } from '@expo-google-fonts/newsreader';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';

import { DataProvider } from '@/db/DataProvider';
import { useAutoSave } from '@/features/backup/autoSave';
import { DriveNotice } from '@/features/backup/DriveNotice';
import { DrivePrompt } from '@/features/backup/DrivePrompt';
import { DevMode } from '@/features/dev/DevPanel';
import { KnownBirds } from '@/features/sound/KnownBirds';
import { Shell } from '@/shell/Shell';

function AutoSave() {
  useAutoSave();
  return null;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_600SemiBold,
    AtkinsonHyperlegibleNext_800ExtraBold,
    Newsreader_400Regular_Italic,
  });
  // A font that fails to load (e.g. web FontFaceObserver timeout) falls back to the system font.
  if (!fontsLoaded && !fontError) return null;

  return (
    <DataProvider>
      <AutoSave />
      <Shell>
        {/* Each page has its own title and way back, on the window the shell draws. */}
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: 'transparent' },
            animation: 'fade',
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add" options={{ presentation: 'modal' }} />
          <Stack.Screen name="wrapped/[year]" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="species/[id]" />
          <Stack.Screen name="region/[id]" />
          <Stack.Screen name="site/[id]" />
          <Stack.Screen name="sighting/[id]" />
          <Stack.Screen name="sources" />
          <Stack.Screen name="import" />
          <Stack.Screen name="settings" />
        </Stack>
        <DrivePrompt />
        <DriveNotice />
        <KnownBirds />
        <DevMode />
      </Shell>
    </DataProvider>
  );
}
