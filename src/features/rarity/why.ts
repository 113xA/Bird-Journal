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
      if (r.status === 'vagrant' && r.scarcity >= 1)
        return t('rarity.why.unrecorded', { country: where });
      // Scarcity is a rank: 0 = the most recorded species in the country, 1 = the least.
      if (r.scarcity < 1 / 3) return t('rarity.why.common', { country: where });
      if (r.scarcity < 2 / 3) return t('rarity.why.uncommon', { country: where });
      return t('rarity.why.scarcity', { country: where });
  }
}
