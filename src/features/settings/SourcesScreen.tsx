import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useReference } from '@/db/DataProvider';
import { sources } from '@/db/reference/queries';
import { Hairline } from '@/ui/Hairline';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';
import { useAsync } from '@/ui/useAsync';
import { Pressable } from '@/ui/touch';

/** Every dataset the app uses, with its license and attribution. */
export function SourcesScreen() {
  const { t } = useTranslation();
  const db = useReference();
  const list = useAsync(() => sources(db), [db]);
  return (
    <Page back title={t('common.sources')}>
      <View style={styles.root}>
        <Text variant="secondary">{t('sources.intro')}</Text>
        {list.status === 'ready' &&
          list.value.map((s) => (
            <View key={s.id} style={styles.item}>
              <Hairline />
              <Pressable onPress={() => Linking.openURL(s.url)} accessibilityRole="link">
                <Text weight="medium" tone="action">
                  {s.name}
                </Text>
              </Pressable>
              <Text variant="secondary">{s.license}</Text>
              <Text variant="caption">{s.attribution}</Text>
            </View>
          ))}
        <Hairline />
        <Pressable
          onPress={() => Linking.openURL('https://open-meteo.com/')}
          accessibilityRole="link"
        >
          <Text variant="caption">{t('sources.weather')}</Text>
        </Pressable>
        <Text variant="caption">{t('sources.app')}</Text>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.m },
  item: { gap: space.xs },
});
