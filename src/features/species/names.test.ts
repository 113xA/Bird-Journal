import { displayNames } from './names';

const pic = { sci: 'Dryocopus martius', nameFr: 'Pic noir', nameEn: 'Black Woodpecker' };

describe('displayNames', () => {
  it('puts the UI language first', () => {
    expect(displayNames(pic, 'fr')).toEqual({
      primary: 'Pic noir',
      latin: 'Dryocopus martius',
      secondary: 'Black Woodpecker',
    });
    expect(displayNames(pic, 'en').primary).toBe('Black Woodpecker');
  });
  it('falls back to the other language, then Latin', () => {
    expect(displayNames({ ...pic, nameFr: null }, 'fr')).toMatchObject({
      primary: 'Black Woodpecker',
      secondary: null,
    });
    expect(displayNames({ ...pic, nameFr: null, nameEn: null }, 'fr').primary).toBe(
      'Dryocopus martius',
    );
  });
});
