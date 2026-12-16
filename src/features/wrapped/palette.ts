import { palette } from '@/ui/tokens';

/** Each Wrapped screen takes one palette colour as its full-bleed ground (DESIGN.md). */
export type Ground = 'nuit' | 'martinPecheur' | 'loriot' | 'heron';

export const GROUND: Record<Ground, { bg: string; ink: string; soft: string }> = {
  nuit: { bg: palette.nuit, ink: palette.heron, soft: palette.roseauDark },
  martinPecheur: { bg: palette.martinPecheur, ink: palette.heron, soft: '#CFE3EA' },
  loriot: { bg: palette.loriot, ink: palette.choucas, soft: '#3E3A26' },
  heron: { bg: palette.heron, ink: palette.choucas, soft: palette.roseau },
};
