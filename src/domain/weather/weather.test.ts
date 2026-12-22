import { FAIR, weatherOf } from './weather';

describe('weatherOf', () => {
  it('shows a fair day when nothing is known', () => {
    expect(weatherOf({})).toEqual(FAIR);
  });

  it('turns heavy rain on, under clouds, even when the average cover is low', () => {
    const w = weatherOf({ weather_code: 65, cloud_cover: 20, visibility: 24000 });
    expect(w.rain).toBe(1);
    expect(w.clouds).toBe(0.8);
    expect(w.thunder).toBe(false);
  });

  it('keeps an open sky open', () => {
    const w = weatherOf({ weather_code: 0, cloud_cover: 0, visibility: 40000, wind_speed_10m: 4 });
    expect(w).toMatchObject({ clouds: 0, rain: 0, snow: 0, fog: 0, wind: 4 });
  });

  it('has thunder only for the thunderstorm codes', () => {
    expect(weatherOf({ weather_code: 95 }).thunder).toBe(true);
    expect(weatherOf({ weather_code: 86 }).thunder).toBe(false);
  });

  it('thickens the fog as the view closes in', () => {
    const fog = (visibility: number) => weatherOf({ weather_code: 3, visibility }).fog;
    expect(fog(20000)).toBe(0);
    expect(fog(2000)).toBeGreaterThan(fog(8000));
    expect(fog(100)).toBeCloseTo(0.9);
    expect(weatherOf({ weather_code: 45, visibility: null }).fog).toBe(0.75);
  });

  it('whitens the ground from the snow that lies, not from the snow that falls', () => {
    expect(weatherOf({ weather_code: 73 }).whiteGround).toBe(0);
    expect(weatherOf({ weather_code: 0, snow_depth: 0.1 }).whiteGround).toBe(1);
  });
});
