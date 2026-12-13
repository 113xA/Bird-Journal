import { Text as RNText, type TextProps } from 'react-native';

import { fonts, useTheme } from './theme';
import { typeScale } from './tokens';

type Variant = 'speciesName' | 'title' | 'body' | 'secondary' | 'caption' | 'latin';

interface Props extends TextProps {
  variant?: Variant;
  tone?: 'ink' | 'secondary' | 'action' | 'onAction';
  weight?: 'regular' | 'medium' | 'bold';
}

const SIZE: Record<Variant, number> = {
  speciesName: typeScale.speciesName,
  title: typeScale.title,
  body: typeScale.body,
  secondary: typeScale.secondary,
  caption: typeScale.caption,
  latin: typeScale.secondary,
};

/** All app text. Latin names use the "latin" variant (Newsreader italic). */
export function Text({ variant = 'body', tone, weight, style, ...rest }: Props) {
  const theme = useTheme();
  const size = SIZE[variant];
  const color =
    theme[tone ?? (variant === 'secondary' || variant === 'caption' ? 'secondary' : 'ink')];
  const family =
    variant === 'latin'
      ? fonts.latin
      : fonts[weight ?? (variant === 'title' || variant === 'speciesName' ? 'bold' : 'regular')];
  return (
    <RNText
      style={[
        { fontFamily: family, fontSize: size, lineHeight: Math.round(size * 1.35), color },
        style,
      ]}
      {...rest}
    />
  );
}
