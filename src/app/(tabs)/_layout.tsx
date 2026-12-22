import { Tabs } from 'expo-router';

/** The pages that stay as they were when you come back. The shell shows the ways between them. */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { display: 'none' },
        sceneStyle: { backgroundColor: 'transparent' },
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="journal" />
      <Tabs.Screen name="map" />
      <Tabs.Screen name="stats" />
      <Tabs.Screen name="places" />
    </Tabs>
  );
}
