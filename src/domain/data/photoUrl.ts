/** Widths Commons serves without making a new file for each request. */
type CommonsWidth = 120 | 330;

/**
 * A small version of a hero photo's address, for lists: Commons resizes on request, iNaturalist
 * stores fixed sizes (240 and 500 pixels). Null for any other host.
 */
export function smallPhotoUrl(heroUrl: string, width: CommonsWidth = 120): string | null {
  if (heroUrl.startsWith('https://commons.wikimedia.org/wiki/Special:FilePath/')) {
    return heroUrl.replace(/\?width=\d+$/, `?width=${width}`);
  }
  if (heroUrl.startsWith('https://inaturalist-open-data.s3.amazonaws.com/photos/')) {
    return heroUrl.replace(/\/large(\.\w+)$/, width > 240 ? '/medium$1' : '/small$1');
  }
  return null;
}
