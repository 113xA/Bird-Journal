import { fuzzyMatch, prefixEdits } from './fuzzy';

const terms = [
  { id: 'robin', term: 'rougegorge familier' },
  { id: 'robin', term: 'european robin' },
  { id: 'redstart', term: 'rougequeue noir' },
  { id: 'kingfisher', term: 'martin pecheur d europe' },
];

describe('prefixEdits', () => {
  it('counts a wrong, missing, extra or swapped letter as one', () => {
    for (const q of ['marton', 'matin', 'marttin', 'matrin'])
      expect(prefixEdits(q, 'martin pecheur', 1)).toBe(1);
    expect(prefixEdits('martin', 'martin pecheur', 1)).toBe(0);
    expect(prefixEdits('merle', 'martin pecheur', 1)).toBeNull();
  });
});

describe('fuzzyMatch', () => {
  it('finds a misspelled name, whichever word was typed', () => {
    expect(fuzzyMatch('rougegorje', terms, 5)).toEqual(['robin']);
    expect(fuzzyMatch('pecheurr', terms, 5)).toEqual(['kingfisher']);
    expect(fuzzyMatch('robyn', terms, 5)).toEqual(['robin']);
  });
  it('asks short queries to be exact', () => {
    expect(fuzzyMatch('ruo', terms, 5)).toEqual([]);
  });
});
