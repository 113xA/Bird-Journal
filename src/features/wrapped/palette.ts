import { palette } from '@/ui/tokens';

/** Each Wrapped screen takes one palette colour as its full-bleed ground (DESIGN.md). */
export type Ground = 'nuit' | 'martinPecheur' | 'loriot' | 'heron';

export interface Colors {
  bg: string;
  ink: string;
  soft: string;
}

export const GROUND: Record<Ground, Colors> = {
  nuit: { bg: palette.night, ink: palette.paper, soft: palette.mist },
  martinPecheur: { bg: palette.sky, ink: palette.paper, soft: '#CFE3EA' },
  loriot: { bg: palette.loriot, ink: palette.ink, soft: '#3E3A26' },
  heron: { bg: palette.paper, ink: palette.ink, soft: palette.slate },
};
