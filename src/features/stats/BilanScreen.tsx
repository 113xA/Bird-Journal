import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BadgesView } from '@/features/badges/BadgesView';
import { RaritiesView } from '@/features/rarity/RaritiesView';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';

import { StatsView } from './StatsView';

type View_ = 'stats' | 'rarities' | 'badges';
const VIEWS: View_[] = ['stats', 'rarities', 'badges'];

/** Bilan tab: numbers, rarities, and goals with badges, under one title. */
export function BilanScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ view?: string }>();
  const view: View_ = VIEWS.find((v) => v === params.view) ?? 'stats';

  const header = (
    <View style={styles.header}>
      <Text variant="title" accessibilityRole="header">
        {t('stats.title')}
      </Text>
      <Segmented
        accessibilityLabel={t('stats.title')}
        value={view}
        onChange={(v) => router.setParams({ view: v })}
        options={VIEWS.map((v) => ({ key: v, label: t(`stats.views.${v}`) }))}
      />
    </View>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {view === 'stats' && <StatsView header={header} />}
      {view === 'rarities' && <RaritiesView header={header} />}
      {view === 'badges' && <BadgesView header={header} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { gap: space.s },
});
