export type Section = 'identification' | 'voice' | 'habitat' | 'diet' | 'breeding' | 'migration';
export type Lang = 'fr' | 'en';

const HEADINGS: Record<Lang, [Section, RegExp][]> = {
  fr: [
    ['identification', /^(description|morphologie|identification|apparence)/i],
    ['voice', /^(vocalisations?|chants?|voix|cris)\b/i],
    ['habitat', /habitat/i],
    ['diet', /^(alimentation|régime alimentaire|nourriture)/i],
    ['breeding', /^(reproduction|nidification)/i],
    ['migration', /^migrations?\b/i],
  ],
  en: [
    ['identification', /^(description|identification|appearance)/i],
    ['voice', /^(vocali[sz]ations?|voice|calls?|songs?)\b/i],
    ['habitat', /habitat/i],
    ['diet', /^(diet|feeding|food)/i],
    ['breeding', /^(breeding|reproduction|nesting)/i],
    ['migration', /^migration/i],
  ],
};

const MAX_CHARS = 1800;

/** Cuts text at the last sentence end before the limit and marks the cut with an ellipsis. */
export function excerpt(text: string, max = MAX_CHARS): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
  return `${end > max / 2 ? cut.slice(0, end + 1) : cut.trimEnd()} …`;
}

/**
 * Splits a plaintext extract (exsectionformat=wiki: "== Heading ==") into profile sections.
 * A section runs to the next heading of the same or higher level; sub-headings are dropped.
 */
export function splitSections(extract: string, lang: Lang): Partial<Record<Section, string>> {
  const lines = extract.split('\n');
  const result: Partial<Record<Section, string>> = {};
  for (let i = 0; i < lines.length; i++) {
    const h = /^(=+)\s*(.+?)\s*=+$/.exec(lines[i]!);
    if (!h) continue;
    const level = h[1]!.length;
    const match = HEADINGS[lang].find(([, re]) => re.test(h[2]!));
    if (!match || result[match[0]]) continue;
    const body: string[] = [];
    for (let j = i + 1; j < lines.length; j++) {
      const sub = /^(=+)\s*.+?\s*=+$/.exec(lines[j]!);
      if (sub && sub[1]!.length <= level) break;
      if (!sub) body.push(lines[j]!);
    }
    const text = body
      .join('\n')
      .replace(/\n{2,}/g, '\n')
      .trim();
    if (text.length >= 40) result[match[0]] = excerpt(text);
  }
  return result;
}
