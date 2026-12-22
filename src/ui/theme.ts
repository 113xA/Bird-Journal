import { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';

import { type Theme, themes } from './tokens';

/** Given by the web shell, where the text follows the sky and not the settings of the device. */
export const ThemeContext = createContext<Theme | null>(null);

export function useTheme(): Theme {
  const given = useContext(ThemeContext);
  const scheme = useColorScheme();
  return given ?? themes[scheme === 'dark' ? 'dark' : 'light'];
}

export const fonts = {
  regular: 'AtkinsonHyperlegibleNext_400Regular',
  semi: 'AtkinsonHyperlegibleNext_600SemiBold',
  heavy: 'AtkinsonHyperlegibleNext_800ExtraBold',
  latin: 'Newsreader_400Regular_Italic',
} as const;
