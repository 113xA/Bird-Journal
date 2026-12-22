/** A phone or a tablet, also an iPad with a keyboard. */
export const handheld =
  matchMedia('(pointer: coarse)').matches ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
