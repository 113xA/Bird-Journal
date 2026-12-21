export interface InatPhoto {
  id: number;
  license_code: string | null;
  attribution: string;
  attribution_name?: string | null;
  url: string;
}

export interface InatTaxon {
  id: number;
  name: string;
  rank: string;
  iconic_taxon_name?: string | null;
  matched_term?: string;
  default_photo?: InatPhoto | null;
  taxon_photos?: { photo: InatPhoto }[];
}

/** Licences we accept, best first. No "ND": the app crops images. */
const LICENSES: Record<string, { name: string; url: string; nc: boolean }> = {
  cc0: { name: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/', nc: false },
  'cc-by': { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/', nc: false },
  'cc-by-sa': {
    name: 'CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    nc: false,
  },
  'cc-by-nc': {
    name: 'CC BY-NC 4.0',
    url: 'https://creativecommons.org/licenses/by-nc/4.0/',
    nc: true,
  },
  'cc-by-nc-sa': {
    name: 'CC BY-NC-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    nc: true,
  },
};

/** The bird species iNaturalist holds under this Latin name, or a synonym spelled the same. */
export function matchInatTaxon(sci: string, results: InatTaxon[]): InatTaxon | null {
  const birds = results.filter((t) => t.rank === 'species' && t.iconic_taxon_name === 'Aves');
  return (
    birds.find((t) => t.name === sci) ??
    birds.find((t) => t.matched_term?.toLowerCase() === sci.toLowerCase()) ??
    null
  );
}

export interface LicensedPhoto {
  heroUrl: string;
  author: string | null;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  nc: boolean;
}

/**
 * The first usable photo in the community's own order (the default photo comes first), taking a
 * non-commercial one only when no free one exists.
 */
export function pickPhoto(photos: InatPhoto[]): LicensedPhoto | null {
  const usable = photos.flatMap((p) => {
    const license = LICENSES[p.license_code ?? ''];
    return license && /\/(square|medium|small|large|original)\.\w+/.test(p.url)
      ? [{ p, license }]
      : [];
  });
  const best = usable.find((u) => !u.license.nc) ?? usable[0];
  if (!best) return null;
  const { p, license } = best;
  return {
    heroUrl: p.url.replace(/\/(square|medium|small|original)(\.\w+)/, '/large$2'),
    author:
      p.attribution_name ?? p.attribution.match(/^\(c\) (.+?), (?:some|no) rights/)?.[1] ?? null,
    license: license.name,
    licenseUrl: license.url,
    sourceUrl: `https://www.inaturalist.org/photos/${p.id}`,
    nc: license.nc,
  };
}
