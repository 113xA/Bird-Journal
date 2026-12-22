import { RARITY_LEVELS, type RarityLevel, rarityLevel } from '../rarity/score';
import { normalizeName } from '../search/normalize';

/** One species in the list of a place. */
export interface ListedBird {
  id: string;
  sci: string;
  nameFr: string | null;
  nameEn: string | null;
  familyFr: string | null;
  familyEn: string | null;
  /** 0–100 for the list's place, or null when not available. */
  rarity: number | null;
  /** Nearest country where the species lives, when it does not live in the list's place. */
  homeId: string | null;
  homeKm: number | null;
}

export type Show = 'all' | 'seen' | 'missing';
export type SortBy = 'common' | 'rarity' | 'family' | 'name';

export interface ListFilter {
  query: string;
  level: RarityLevel | null;
  show: Show;
  sort: SortBy;
  lang: 'fr' | 'en';
}

/**
 * The birds a found feather may come from: not seen yet, living where the list is about, and common
 * enough to go and find. A place with none of those left gives its rarer birds, then its visitors.
 */
export function birdsToFind<B extends ListedBird>(birds: B[], seen: ReadonlySet<string>): B[] {
  const missing = birds.filter((b) => !seen.has(b.id));
  const local = missing.filter((b) => b.homeId == null);
  const near = local.filter((b) => (b.rarity ?? 100) < 40);
  return near.length ? near : local.length ? local : missing;
}

/** Rarity of a bird: where it was seen, else in the list being looked at. */
export type ScoreOf = (b: ListedBird) => number | null;

export const levelOf = (score: number | null): RarityLevel | null =>
  score == null ? null : rarityLevel(score);

export const listedName = (b: ListedBird, lang: 'fr' | 'en'): string =>
  (lang === 'fr' ? (b.nameFr ?? b.nameEn) : (b.nameEn ?? b.nameFr)) ?? b.sci;

const texts = new WeakMap<ListedBird, string>();
/** What a search looks through. Kept, because every keystroke reads it for 11,000 birds. */
function searchText(b: ListedBird): string {
  let text = texts.get(b);
  if (text == null) {
    text = normalizeName(
      [b.nameFr, b.nameEn, b.sci, b.familyFr, b.familyEn].filter(Boolean).join(' '),
    );
    texts.set(b, text);
  }
  return text;
}

/** The birds to show, in order. `birds` comes in family order. */
export function filterBirds(
  birds: readonly ListedBird[],
  seen: ReadonlySet<string>,
  scoreOf: ScoreOf,
  { query, level, show, sort, lang }: ListFilter,
): ListedBird[] {
  const words = normalizeName(query).split(' ').filter(Boolean);
  const out = birds.filter((b) => {
    if (show !== 'all' && seen.has(b.id) !== (show === 'seen')) return false;
    if (level && levelOf(scoreOf(b)) !== level) return false;
    return words.length === 0 || words.every((w) => searchText(b).includes(w));
  });
  // Birds without a score go last either way.
  if (sort === 'common') out.sort((a, b) => (scoreOf(a) ?? 101) - (scoreOf(b) ?? 101));
  if (sort === 'rarity') out.sort((a, b) => (scoreOf(b) ?? -1) - (scoreOf(a) ?? -1));
  if (sort === 'name') {
    const { compare } = new Intl.Collator(lang);
    out.sort((a, b) => compare(listedName(a, lang), listedName(b, lang)));
  }
  return out;
}

export type LevelCounts = Record<RarityLevel, { seen: number; total: number }>;

export function countLevels(
  birds: readonly ListedBird[],
  seen: ReadonlySet<string>,
  scoreOf: ScoreOf,
): LevelCounts {
  const out = Object.fromEntries(
    RARITY_LEVELS.map((l) => [l, { seen: 0, total: 0 }]),
  ) as LevelCounts;
  for (const b of birds) {
    const level = levelOf(scoreOf(b));
    if (!level) continue;
    out[level].total++;
    if (seen.has(b.id)) out[level].seen++;
  }
  return out;
}

/**
 * How far through its rarity level a position in the list is, 0 (most common) to 1, for the climb.
 * Null when the list is not in rarity order.
 */
export function climbAt(
  shown: readonly ListedBird[],
  index: number,
  scoreOf: ScoreOf,
  sort: SortBy,
): { level: RarityLevel; part: number } | null {
  if (sort !== 'common' && sort !== 'rarity') return null;
  const bird = shown[Math.min(index, shown.length - 1)];
  const score = bird ? scoreOf(bird) : null;
  if (score == null) return null;
  const level = rarityLevel(score);
  const first = shown.findIndex((b) => levelOf(scoreOf(b)) === level);
  const last = shown.findLastIndex((b) => levelOf(scoreOf(b)) === level);
  const part = Math.min(1, Math.max(0, (index - first) / Math.max(1, last - first)));
  return { level, part: sort === 'rarity' ? 1 - part : part };
}
