/**
 * Normalizes a name for accent- and case-insensitive search:
 * "Pic épeiche" -> "pic epeiche", "Œdicnème criard" -> "oedicneme criard".
 */
export function normalizeName(input: string): string {
  return input
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
