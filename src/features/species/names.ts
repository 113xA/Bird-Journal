import type { TaxonSummary } from '@/db/reference/types';
import type { Lang } from '@/i18n';

export interface DisplayNames {
  primary: string;
  latin: string;
  secondary: string | null;
}

/**
 * French UI: French name, Latin, then English. English UI: English name first.
 * Falls back to the other language, then to the Latin name.
 */
export function displayNames(
  t: Pick<TaxonSummary, 'sci' | 'nameFr' | 'nameEn'>,
  lang: Lang,
): DisplayNames {
  const [first, second] = lang === 'fr' ? [t.nameFr, t.nameEn] : [t.nameEn, t.nameFr];
  const primary = first ?? second ?? t.sci;
  return { primary, latin: t.sci, secondary: first && second && second !== first ? second : null };
}
