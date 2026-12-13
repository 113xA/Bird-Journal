import { useTranslation } from 'react-i18next';

import { Placeholder } from '@/ui/Placeholder';

export default function StatsScreen() {
  const { t } = useTranslation();
  return <Placeholder title={t('tabs.stats')} body={t('common.comingSoon', { n: 4 })} />;
}
