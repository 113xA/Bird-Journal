import { excerpt, splitSections } from './wiki.ts';

const lorem = (n: number) => 'Une phrase assez longue pour le test. '.repeat(n).trim();

describe('splitSections', () => {
  it('maps French headings, keeps subsections, stops at the next sibling', () => {
    const extract = [
      'Intro.',
      '== Description ==',
      lorem(2),
      '=== Plumage ===',
      lorem(1),
      '== Comportement ==',
      '=== Alimentation ===',
      lorem(2),
      '=== Nidification ===',
      lorem(2),
      '== Répartition et habitat ==',
      lorem(2),
      '== Notes et références ==',
      'ref',
    ].join('\n');
    const s = splitSections(extract, 'fr');
    expect(Object.keys(s).sort()).toEqual(['breeding', 'diet', 'habitat', 'identification']);
    expect(s.identification).toBe(`${lorem(2)}\n${lorem(1)}`);
    expect(s.diet).toBe(lorem(2));
  });

  it('ignores very short sections', () => {
    expect(splitSections('== Diet ==\nInsects.', 'en')).toEqual({});
  });
});

describe('excerpt', () => {
  it('cuts at a sentence end and marks the cut', () => {
    const text = lorem(100);
    const out = excerpt(text, 200);
    expect(out.length).toBeLessThanOrEqual(202);
    expect(out.endsWith('. …')).toBe(true);
  });
  it('leaves short text alone', () => {
    expect(excerpt('Short.', 200)).toBe('Short.');
  });
});
