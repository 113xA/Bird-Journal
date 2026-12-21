import { siteAt } from './sites';

const site = (id: string, lat: number, radiusM = 200) => ({ id, name: id, lat, lon: 2, radiusM });

describe('siteAt', () => {
  it('takes the nearest site that covers the position', () => {
    const sites = [site('a', 48), site('b', 48.001), site('far', 49)];
    expect(siteAt(sites, { lat: 48.0008, lon: 2 })?.id).toBe('b');
    expect(siteAt(sites, { lat: 48.01, lon: 2 })).toBeNull();
    expect(siteAt([site('wide', 48, 5000)], { lat: 48.01, lon: 2 })?.id).toBe('wide');
  });
});
