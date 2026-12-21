/** Typos allowed in a query: none under 4 letters, where nearly everything would match. */
export const typosFor = (length: number) => (length < 4 ? 0 : length < 7 ? 1 : 2);

/**
 * Fewest edits (insert, delete, replace, swap two neighbours) that turn `query` into the start of
 * `text`, or null when it takes more than `max`. The start, so a name still being typed matches.
 */
export function prefixEdits(query: string, text: string, max: number): number | null {
  const width = Math.min(text.length, query.length + max);
  let before: number[] = [];
  let prev = Array.from({ length: width + 1 }, (_, j) => j);
  for (let i = 1; i <= query.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= width; j++) {
      const same = query[i - 1] === text[j - 1];
      let d = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && query[i - 1] === text[j - 2] && query[i - 2] === text[j - 1])
        d = Math.min(d, before[j - 2]! + 1);
      row.push(d);
      if (d < best) best = d;
    }
    if (best > max) return null;
    before = prev;
    prev = row;
  }
  const edits = Math.min(...prev);
  return edits <= max ? edits : null;
}

export interface SearchTerm {
  id: string;
  /** Normalized name (see normalizeName). */
  term: string;
}

/**
 * Ids whose name, or a word of it, starts like the query give or take a typo or two. Fewest
 * typos first; equal ones keep the order of `terms`.
 */
export function fuzzyMatch(query: string, terms: readonly SearchTerm[], limit: number): string[] {
  const max = typosFor(query.length);
  if (max === 0) return [];
  const best = new Map<string, number>();
  for (const { id, term } of terms) {
    for (let at = 0; at >= 0; at = next(term, at)) {
      const edits = prefixEdits(query, at === 0 ? term : term.slice(at), max);
      if (edits !== null && edits < (best.get(id) ?? Infinity)) best.set(id, edits);
    }
  }
  return [...best]
    .sort((a, b) => a[1] - b[1])
    .slice(0, limit)
    .map(([id]) => id);
}

/** Start of the next word, or -1. */
function next(term: string, at: number): number {
  const space = term.indexOf(' ', at);
  return space < 0 ? -1 : space + 1;
}
