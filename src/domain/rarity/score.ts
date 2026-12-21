/** From this distance on, a bird is as far from home as it gets. */
const FAR_KM = 4000;

export const RARITY_LEVELS = ['common', 'uncommon', 'rare', 'veryRare', 'exceptional'] as const;
export type RarityLevel = (typeof RARITY_LEVELS)[number];

/** The nearest place where a species is at home, seen from somewhere else. */
export interface NearestHome {
  km: number;
  /** Scarcity of the species there, 0–1. */
  scarcity: number;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/**
 * One rarity score, 0–100: how uncommon the species is, or how far it is from home. Either is
 * enough to make it rare (docs/PLAN_V2.md, One rarity score).
 *
 * @param scarcity in the place itself, 0–1, or null when it was never recorded there
 * @param home null when the species is at home in the place, undefined when no home is known
 */
export function rarityScore(
  scarcity: number | null,
  home: NearestHome | null | undefined,
): number | null {
  if (!home) return scarcity == null ? null : Math.round(clamp(scarcity) * 100);
  const away = 1 - (1 - clamp(home.scarcity)) * (1 - Math.sqrt(clamp(home.km / FAR_KM)));
  return Math.round(Math.max(clamp(scarcity ?? 0), away) * 100);
}

export function rarityLevel(score: number): RarityLevel {
  return RARITY_LEVELS[Math.min(4, Math.floor(score / 20))]!;
}
