import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router, Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { type ColorValue, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { bottomInset } from '@/ui/bottomInset';
import { fonts, useTheme } from '@/ui/theme';

type IconName = keyof typeof MaterialIcons.glyphMap;
function TabIcon({ name, color, size }: { name: IconName; color: ColorValue; size: number }) {
  return (
    <MaterialIcons name={name} color={typeof color === 'string' ? color : undefined} size={size} />
  );
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // On the web the shell shows the way from page to page, and the sky is behind them all.
  const web = Platform.OS === 'web';
  const bar = web
    ? { display: 'none' as const }
    : { backgroundColor: theme.surface, borderTopColor: theme.hairline };
  return (
    <Tabs
      safeAreaInsets={{ bottom: bottomInset(insets.bottom) }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.action,
        tabBarInactiveTintColor: theme.secondary,
        tabBarStyle: bar,
        tabBarLabelStyle: { fontFamily: fonts.semi, fontSize: 12 },
        sceneStyle: { backgroundColor: web ? 'transparent' : theme.surface },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.birds'),
          tabBarIcon: (p) => <TabIcon name="checklist" {...p} />,
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{
          title: t('tabs.journal'),
          tabBarIcon: (p) => <TabIcon name="menu-book" {...p} />,
        }}
      />
      <Tabs.Screen
        name="add-placeholder"
        options={{
          title: t('tabs.add'),
          tabBarButton: () => (
            <View style={styles.addWrap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('tabs.add')}
                testID="add-button"
                onPress={() => router.push('/add')}
                style={[styles.add, { backgroundColor: theme.action }]}
              >
                <MaterialIcons name="add" size={30} color={theme.onAction} />
              </Pressable>
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="map"
        options={{ title: t('tabs.map'), tabBarIcon: (p) => <TabIcon name="map" {...p} /> }}
      />
      <Tabs.Screen
        name="stats"
        options={{ title: t('tabs.stats'), tabBarIcon: (p) => <TabIcon name="insights" {...p} /> }}
      />
      {/* Reached from the bird list, behind the name of the place. */}
      <Tabs.Screen name="places" options={{ title: t('tabs.places'), href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  addWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  add: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
