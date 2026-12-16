import type { TFunction } from 'i18next';

import type { Rarity } from '@/domain/rarity/rarity';

/** The "why" line: names the factor that adds the most to the score. */
export function whyLine(r: Rarity, country: string | undefined, t: TFunction): string {
  const where = country ?? t('rarity.thisCountry');
  switch (r.factor) {
    case 'iucn':
      return t(`rarity.why.iucn.${r.iucn ?? 'LC'}`, { defaultValue: t('rarity.why.iucn.other') });
    case 'status':
      return t(`rarity.why.status.${r.status}`, { country: where });
    default:
      return r.status === 'vagrant' && r.scarcity >= 1
        ? t('rarity.why.unrecorded', { country: where })
        : t('rarity.why.scarcity', { country: where });
  }
}
