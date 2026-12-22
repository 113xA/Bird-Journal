/** The weather as the sky shows it. Every amount goes from 0 to 1. */
export interface Weather {
  clouds: number;
  rain: number;
  snow: number;
  fog: number;
  thunder: boolean;
  /** km/h */
  wind: number;
  /** Snow lying on the ground. */
  whiteGround: number;
}

/** What is shown until the real weather is known: a fair day. */
export const FAIR: Weather = {
  clouds: 0.45,
  rain: 0,
  snow: 0,
  fog: 0,
  thunder: false,
  wind: 10,
  whiteGround: 0,
};

/** Current conditions as Open-Meteo gives them; a value it does not have is missing or null. */
export interface Conditions {
  /** WMO weather interpretation code. */
  weather_code?: number | null;
  /** Percent. */
  cloud_cover?: number | null;
  /** Meters. */
  visibility?: number | null;
  /** km/h */
  wind_speed_10m?: number | null;
  /** Meters. */
  snow_depth?: number | null;
}

/** How hard it falls, for the WMO codes of drizzle, rain, showers and thunderstorms. */
const RAIN: Record<number, number> = {
  51: 0.2,
  53: 0.3,
  55: 0.4,
  56: 0.25,
  57: 0.4,
  61: 0.4,
  63: 0.65,
  65: 1,
  66: 0.4,
  67: 0.9,
  80: 0.5,
  81: 0.75,
  82: 1,
  95: 0.8,
  96: 0.9,
  99: 1,
};
const SNOW: Record<number, number> = { 71: 0.4, 73: 0.7, 75: 1, 77: 0.3, 85: 0.5, 86: 1 };

const part = (x: number) => Math.min(1, Math.max(0, x));
/** From here on, haze starts to show; at the second distance fog hides nearly everything. */
const CLEAR_M = 15000;
const THICK_M = 300;

export function weatherOf(now: Conditions): Weather {
  const code = now.weather_code ?? -1;
  const rain = RAIN[code] ?? 0;
  const snow = SNOW[code] ?? 0;
  const falling = rain > 0 || snow > 0;
  const clouds =
    now.cloud_cover == null ? (falling ? 1 : FAIR.clouds) : part(now.cloud_cover / 100);
  const seen = Math.max(1, now.visibility ?? CLEAR_M);
  const haze = 0.9 * part(Math.log(CLEAR_M / seen) / Math.log(CLEAR_M / THICK_M));
  return {
    // Rain never falls from an open sky, whatever the average over the area says.
    clouds: falling ? Math.max(clouds, 0.8) : clouds,
    rain,
    snow,
    fog: code === 45 || code === 48 ? Math.max(haze, 0.75) : haze,
    thunder: code >= 95 && code <= 99,
    wind: Math.max(0, now.wind_speed_10m ?? FAIR.wind),
    whiteGround: part((now.snow_depth ?? 0) / 0.05),
  };
}
