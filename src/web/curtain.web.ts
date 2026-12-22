/** A picture of the sky as it was last seen, and whether the text on it was light. */
export interface LastSky {
  image: string;
  dark: boolean;
}

declare global {
  interface Window {
    /** The loading screen, there before the app is (`public/index.html`). */
    curtain?: { raise(): void; lift(): void };
    /** The sky of an earlier visit at about this time of day. */
    lastSky?: { read(): LastSky | null; save(sky: LastSky): void };
  }
}

export const raiseCurtain = (): void => window.curtain?.raise();
export const liftCurtain = (): void => window.curtain?.lift();
export const readLastSky = (): LastSky | null => window.lastSky?.read() ?? null;
export const saveLastSky = (sky: LastSky): void => window.lastSky?.save(sky);
