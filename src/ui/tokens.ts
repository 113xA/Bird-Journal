// Design tokens. Source of truth: docs/DESIGN.md.

export const palette = {
  heron: '#ECEFEC',
  nuit: '#172126',
  choucas: '#1E2528',
  roseau: '#5E6455',
  roseauDark: '#A3AB98',
  martinPecheur: '#0B6B88',
  martinPecheurDark: '#4FB3D1',
  loriot: '#E2B007',
} as const;

export type ColorScheme = 'light' | 'dark';

export interface Theme {
  surface: string;
  ink: string;
  secondary: string;
  action: string;
  onAction: string;
  lifer: string;
  hairline: string;
}

export const themes: Record<ColorScheme, Theme> = {
  light: {
    surface: palette.heron,
    ink: palette.choucas,
    secondary: palette.roseau,
    action: palette.martinPecheur,
    onAction: '#FFFFFF',
    lifer: palette.loriot,
    hairline: palette.roseau,
  },
  dark: {
    surface: palette.nuit,
    ink: palette.heron,
    secondary: palette.roseauDark,
    action: palette.martinPecheurDark,
    onAction: palette.nuit,
    lifer: palette.loriot,
    hairline: palette.roseauDark,
  },
};

/** Type scale in points at 100% dynamic type. */
export const typeScale = {
  speciesName: 34,
  title: 24,
  body: 17,
  secondary: 15,
  caption: 13,
} as const;

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 40 } as const;

export const minTouchTarget = 48;
