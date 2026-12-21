import type { TFunction } from 'i18next';

import type { Rarity } from '@/domain/rarity/rarity';
import { rarityLevel } from '@/domain/rarity/score';

/** The "why" line: how uncommon the species is in the country, or how far it is from home. */
export function whyLine(
  r: Rarity,
  country: string | undefined,
  home: string | undefined,
  t: TFunction,
): string {
  const where = country ?? t('rarity.thisCountry');
  if (r.reason === 'distance' && home) {
    if (!r.homeKm) return t('rarity.why.nextDoor', { home });
    return t('rarity.why.distance', { home, km: r.homeKm.toLocaleString(t('rarity.locale')) });
  }
  return t(`rarity.why.${rarityLevel(r.score)}`, { country: where });
}
