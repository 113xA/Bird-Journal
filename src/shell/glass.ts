import { DefaultTheme } from 'expo-router';

import { type Theme, themes } from '@/ui/tokens';

/** On glass there is no ground of its own; what lies on it is a sheet that lets some sky through. */
export const GLASS: Record<'light' | 'dark', Theme> = {
  light: { ...themes.light, surface: 'rgba(238, 245, 251, 0.86)' },
  dark: { ...themes.dark, surface: 'rgba(20, 30, 44, 0.86)' },
};

/** The navigator draws no ground either. */
export const CLEAR = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: 'transparent' },
};
