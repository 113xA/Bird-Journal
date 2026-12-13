import type { ProfileSection } from '@/db/reference/types';
import type { Lang } from '@/i18n';

export const SECTION_ORDER = [
  'identification',
  'voice',
  'habitat',
  'diet',
  'breeding',
  'migration',
  'range',
] as const;
export type SectionKey = (typeof SECTION_ORDER)[number];

/** The section in the UI language, else in the other language (flagged), else null. */
export function pickSection(
  sections: ProfileSection[],
  key: SectionKey,
  lang: Lang,
): { section: ProfileSection; otherLang: boolean } | null {
  const own = sections.find((s) => s.section === key && s.lang === lang);
  if (own) return { section: own, otherLang: false };
  const other = sections.find((s) => s.section === key);
  return other ? { section: other, otherLang: true } : null;
}

/** "45–57 g", "12 days"; null when both bounds are missing. */
export function formatRange(min: number | null, max: number | null, unit: string): string | null {
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  if (min == null && max == null) return null;
  const body =
    min != null && max != null && min !== max ? `${fmt(min)}–${fmt(max)}` : fmt((min ?? max)!);
  return unit ? `${body} ${unit}` : body;
}
