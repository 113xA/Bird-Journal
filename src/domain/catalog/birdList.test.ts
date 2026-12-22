import {
  birdsToFind,
  climbAt,
  countLevels,
  filterBirds,
  type ListedBird,
  type ListFilter,
} from './birdList';

const bird = (id: string, nameFr: string, nameEn: string, rarity: number | null): ListedBird => ({
  id,
  sci: `Sci ${id}`,
  nameFr,
  nameEn,
  familyFr: 'Famille',
  familyEn: 'Family',
  rarity,
  homeId: null,
  homeKm: null,
});
const birds = [
  bird('owl', 'Hibou des marais', 'Short-eared Owl', 21),
  bird('robin', 'Rougegorge familier', 'European Robin', 2),
  bird('jay', 'Geai bleu', 'Blue Jay', 98),
  bird('egret', 'Élanion blanc', 'Black-winged Kite', null),
];
const score = (b: ListedBird) => b.rarity;
const base: ListFilter = { query: '', level: null, show: 'all', sort: 'family', lang: 'fr' };
const ids = (f: Partial<ListFilter>, seen: string[] = []) =>
  filterBirds(birds, new Set(seen), score, { ...base, ...f }).map((b) => b.id);

describe('filterBirds', () => {
  it('keeps the family order it is given', () => {
    expect(ids({})).toEqual(['owl', 'robin', 'jay', 'egret']);
  });

  it('searches every word in both languages, without accents', () => {
    expect(ids({ query: 'marais hibou' })).toEqual(['owl']);
    expect(ids({ query: 'blue' })).toEqual(['jay']);
    expect(ids({ query: 'elanion' })).toEqual(['egret']);
  });

  it('filters by rarity level and by seen', () => {
    expect(ids({ level: 'exceptional' })).toEqual(['jay']);
    expect(ids({ show: 'seen' }, ['robin'])).toEqual(['robin']);
    expect(ids({ show: 'missing' }, ['robin'])).toEqual(['owl', 'jay', 'egret']);
  });

  it('sorts by rarity both ways, unrated birds last', () => {
    expect(ids({ sort: 'common' })).toEqual(['robin', 'owl', 'jay', 'egret']);
    expect(ids({ sort: 'rarity' })).toEqual(['jay', 'owl', 'robin', 'egret']);
  });

  it('sorts by name in the language shown, accents aside', () => {
    expect(ids({ sort: 'name' })).toEqual(['egret', 'jay', 'owl', 'robin']);
  });
});

describe('countLevels', () => {
  it('counts seen and total per level', () => {
    const c = countLevels(birds, new Set(['robin', 'egret']), score);
    expect(c.common).toEqual({ seen: 1, total: 1 });
    expect(c.uncommon).toEqual({ seen: 0, total: 1 });
    expect(c.rare).toEqual({ seen: 0, total: 0 });
  });
});

describe('climbAt', () => {
  const run = [0, 5, 10, 25].map((r, i) => bird(String(i), '', '', r));

  it('rises through a level with the position in it', () => {
    expect(climbAt(run, 0, score, 'common')).toEqual({ level: 'common', part: 0 });
    expect(climbAt(run, 1, score, 'common')).toEqual({ level: 'common', part: 0.5 });
    expect(climbAt(run, 3, score, 'common')).toEqual({ level: 'uncommon', part: 0 });
  });

  it('comes down when the rarest are first, and stays still in other orders', () => {
    const down = [...run].reverse();
    expect(climbAt(down, 1, score, 'rarity')).toEqual({ level: 'common', part: 1 });
    expect(climbAt(run, 1, score, 'name')).toBeNull();
    expect(climbAt([], 0, score, 'common')).toBeNull();
  });
});

describe('birdsToFind', () => {
  const away = { ...bird('ibis', 'Ibis sacré', 'Sacred Ibis', 12), homeId: 'EG', homeKm: 3000 };
  const from = (seen: string[]) => birdsToFind([...birds, away], new Set(seen)).map((b) => b.id);

  it('gives birds within reach that live in the place of the list', () => {
    expect(from([])).toEqual(['owl', 'robin']);
    expect(from(['robin'])).toEqual(['owl']);
  });

  it('goes on to rarer birds, then to birds from elsewhere', () => {
    expect(from(['owl', 'robin'])).toEqual(['jay', 'egret']);
    expect(from(['owl', 'robin', 'jay', 'egret'])).toEqual(['ibis']);
    expect(from(['owl', 'robin', 'jay', 'egret', 'ibis'])).toEqual([]);
  });
});
