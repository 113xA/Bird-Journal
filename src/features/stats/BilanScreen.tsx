import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { BadgesView } from '@/features/badges/BadgesView';
import { RaritiesView } from '@/features/rarity/RaritiesView';
import { Segmented } from '@/ui/Segmented';

import { StatsView } from './StatsView';

type View_ = 'stats' | 'rarities' | 'badges';
const VIEWS: View_[] = ['stats', 'rarities', 'badges'];

/** Bilan tab: numbers, rarities, and goals with badges, under one title. */
export function BilanScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ view?: string }>();
  const view: View_ = VIEWS.find((v) => v === params.view) ?? 'stats';

  const header = (
    <Segmented
      accessibilityLabel={t('stats.title')}
      value={view}
      onChange={(v) => router.setParams({ view: v })}
      options={VIEWS.map((v) => ({ key: v, label: t(`stats.views.${v}`) }))}
    />
  );
  if (view === 'rarities') return <RaritiesView header={header} />;
  if (view === 'badges') return <BadgesView header={header} />;
  return <StatsView header={header} />;
}
