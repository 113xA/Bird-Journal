import { offlineStyle, PACK_MINZOOM } from './style';

const input = {
  world: { id: 'world', url: 'pmtiles://world' },
  packs: [{ id: 'pack-be', url: 'pmtiles://be' }],
  glyphs: 'https://x/fonts/{fontstack}/{range}.pbf',
  sprite: 'https://x/sprites/v4/light',
  dark: false,
  lang: 'fr' as const,
  attribution: '© OpenStreetMap contributors',
};

describe('offlineStyle', () => {
  it('draws the world, then each pack from PACK_MINZOOM with unique layer ids', () => {
    const style = offlineStyle(input);
    expect(Object.keys(style.sources)).toEqual(['world', 'pack-be']);
    const ids = style.layers.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    const pack = style.layers.filter((l) => l.id.startsWith('pack-be:'));
    expect(pack.length).toBeGreaterThan(0);
    expect(pack.every((l) => (l.minzoom ?? 0) >= PACK_MINZOOM && l.type !== 'background')).toBe(
      true,
    );
    expect(style.layers.filter((l) => l.type === 'background')).toHaveLength(1);
  });

  it('uses only the fonts the maps site hosts', () => {
    const fonts = new Set(
      JSON.stringify(offlineStyle(input).layers).match(/Noto Sans [A-Za-z]+/g) ?? [],
    );
    for (const f of fonts)
      expect([
        'Noto Sans Regular',
        'Noto Sans Medium',
        'Noto Sans Italic',
        'Noto Sans Devanagari',
      ]).toContain(f);
  });
});
