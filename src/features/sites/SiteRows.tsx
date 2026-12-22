import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { minTouchTarget, space } from '@/ui/tokens';
import { Pressable } from '@/ui/touch';

/** Sites with their species count; each opens its own list. */
export function SiteRows({
  rows,
}: {
  rows: { site: { id: string; name: string }; species: number }[];
}) {
  const { t } = useTranslation();
  return rows.map(({ site, species }, i) => (
    <View key={site.id}>
      {i > 0 && <Hairline />}
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(`/site/${site.id}`)}
        style={styles.row}
      >
        <Text style={styles.name}>{site.name}</Text>
        <Text variant="secondary" style={styles.num}>
          {t('stats.species', { count: species })}
        </Text>
      </Pressable>
    </View>
  ));
}

const styles = StyleSheet.create({
  row: { minHeight: minTouchTarget, flexDirection: 'row', alignItems: 'center', gap: space.m },
  name: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
});
