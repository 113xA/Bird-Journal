import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from './Text';
import { space } from './tokens';

export function Placeholder({ title, body }: { title: string; body: string }) {
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.inner}>
        <Text variant="title">{title}</Text>
        <Text variant="secondary">{body}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  inner: { padding: space.m, gap: space.s },
});
