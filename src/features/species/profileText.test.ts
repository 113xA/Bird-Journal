import { formatRange, pickSection } from './profileText';

const s = (section: string, lang: string) => ({
  section,
  lang,
  text: 'x',
  sourceId: 'w',
  sourceUrl: null,
});

describe('pickSection', () => {
  it('prefers the UI language and flags fallbacks', () => {
    const list = [s('habitat', 'en'), s('habitat', 'fr'), s('range', 'en')];
    expect(pickSection(list, 'habitat', 'fr')).toMatchObject({
      otherLang: false,
      section: { lang: 'fr' },
    });
    expect(pickSection(list, 'range', 'fr')).toMatchObject({ otherLang: true });
    expect(pickSection(list, 'voice', 'fr')).toBeNull();
  });
});

describe('formatRange', () => {
  it('formats single values and ranges', () => {
    expect(formatRange(4.8, 4.8, 'eggs')).toBe('4.8 eggs');
    expect(formatRange(12, 14, 'days')).toBe('12–14 days');
    expect(formatRange(null, null, 'g')).toBeNull();
    expect(formatRange(1, 1, '')).toBe('1');
  });
});
