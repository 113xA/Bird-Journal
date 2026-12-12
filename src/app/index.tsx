import { StyleSheet, Text, useColorScheme, View } from 'react-native';

import { space, themes, typeScale } from '@/ui/tokens';

// Placeholder until milestone 2 (journal screen).
export default function Index() {
  const theme = themes[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <View style={styles.root}>
      <Text style={[styles.title, { color: theme.ink }]}>Bird Journal</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: space.l },
  title: { fontSize: typeScale.title },
});
