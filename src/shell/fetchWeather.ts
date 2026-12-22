import type { Conditions } from '@/domain/weather/weather';

/** Current conditions at a place ("50.6,5.6"), from Open-Meteo (CC BY 4.0, no key). */
export async function fetchWeather(place: string): Promise<Conditions> {
  const [latitude = '', longitude = ''] = place.split(',');
  const query = new URLSearchParams({
    latitude,
    longitude,
    current: 'weather_code,cloud_cover,visibility,wind_speed_10m,snow_depth',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`);
  if (!res.ok) throw new Error(`Weather: ${res.status}`);
  const { current } = (await res.json()) as { current?: Conditions };
  if (!current) throw new Error('Weather: no current conditions');
  return current;
}
