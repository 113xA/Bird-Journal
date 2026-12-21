/**
 * A small version of a hero photo's address, for lists: Commons resizes on request, iNaturalist
 * stores fixed sizes. Null for any other host.
 */
export function smallPhotoUrl(heroUrl: string): string | null {
  if (heroUrl.startsWith('https://commons.wikimedia.org/wiki/Special:FilePath/')) {
    return heroUrl.replace(/\?width=\d+$/, '?width=120');
  }
  if (heroUrl.startsWith('https://inaturalist-open-data.s3.amazonaws.com/photos/')) {
    return heroUrl.replace(/\/large(\.\w+)$/, '/small$1');
  }
  return null;
}
