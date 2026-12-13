import { useTranslation } from 'react-i18next';

import { Placeholder } from '@/ui/Placeholder';

export default function MapScreen() {
  const { t } = useTranslation();
  return <Placeholder title={t('tabs.map')} body={t('common.comingSoon', { n: 3 })} />;
}
