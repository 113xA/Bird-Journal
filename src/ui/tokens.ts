// Design tokens. Source of truth: docs/DESIGN.md.

export const palette = {
  day: '#E3EDF6',
  night: '#0E1928',
  ink: '#0A1A2A',
  paper: '#F1F6FB',
  slate: '#1F3344',
  mist: '#B4C3D2',
  sky: '#0A56B0',
  skyDark: '#86C5FF',
  loriot: '#E2B007',
} as const;

export type ColorScheme = 'light' | 'dark';

export interface Theme {
  /** Light text on a dark ground. On the web this follows the sky, not the device. */
  dark: boolean;
  /** Opaque on phones; on the web the page itself is glass and this is for what lies on it. */
  surface: string;
  ink: string;
  /** Text on a surface filled with ink: the main button, a chosen filter. */
  onInk: string;
  secondary: string;
  action: string;
  onAction: string;
  lifer: string;
  /** Thin lines, and the empty part of a bar. */
  hairline: string;
  /** Fields and groups of choices, a little sunk. */
  well: string;
  /** The chosen one of a group. */
  lit: string;
}

export const themes: Record<ColorScheme, Theme> = {
  light: {
    dark: false,
    surface: palette.day,
    ink: palette.ink,
    onInk: palette.paper,
    secondary: palette.slate,
    action: palette.sky,
    onAction: '#FFFFFF',
    lifer: palette.loriot,
    hairline: 'rgba(10, 26, 42, 0.16)',
    well: 'rgba(255, 255, 255, 0.38)',
    lit: 'rgba(255, 255, 255, 0.72)',
  },
  dark: {
    dark: true,
    surface: palette.night,
    ink: palette.paper,
    onInk: palette.ink,
    secondary: palette.mist,
    action: palette.skyDark,
    onAction: palette.ink,
    lifer: palette.loriot,
    hairline: 'rgba(241, 246, 251, 0.18)',
    well: 'rgba(255, 255, 255, 0.09)',
    lit: 'rgba(255, 255, 255, 0.2)',
  },
};

/** Type scale in points at 100% dynamic type. */
export const typeScale = {
  speciesName: 34,
  title: 28,
  heading: 20,
  body: 17,
  secondary: 15,
  caption: 13,
} as const;

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 40 } as const;

export const minTouchTarget = 48;

export const radius = { field: 24, card: 22, photo: 16 } as const;
