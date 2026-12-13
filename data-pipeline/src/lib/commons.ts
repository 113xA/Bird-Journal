/** Wikimedia Commons imageinfo helpers. Only free licenses that allow commercial reuse are kept. */

export interface CommonsPage {
  title: string;
  missing?: boolean;
  imageinfo?: {
    thumburl?: string;
    url: string;
    descriptionurl: string;
    mime?: string;
    extmetadata?: Record<string, { value: string } | undefined>;
  }[];
  categories?: { title: string }[];
}

export interface CommonsImage {
  file: string;
  /** 1280 px rendition served by Commons, fetched by the app on demand. */
  heroUrl: string;
  thumbUrl: string | null;
  sourceUrl: string;
  author: string | null;
  license: string;
  licenseUrl: string | null;
  featured: boolean;
}

export const QUALITY_CATEGORIES = [
  'Category:Quality images',
  'Category:Featured pictures on Wikimedia Commons',
];

/** Normalized license label, or null when the license is not one we accept. */
export function acceptedLicense(short: string | null | undefined): string | null {
  const s = (short ?? '').trim();
  if (/\b(NC|ND)\b/i.test(s)) return null;
  if (/^CC0\b/i.test(s)) return 'CC0';
  if (/^(public domain|PD\b|PD-)/i.test(s)) return 'Public domain';
  const cc = s.match(/^CC BY(-SA)? (\d\.\d)/i);
  if (cc) return `CC BY${cc[1] ? '-SA' : ''} ${cc[2]}`;
  return null;
}

/** Plain text from the HTML Commons puts in Artist ("<a …>Name</a>" -> "Name"). */
export function stripHtml(html: string | undefined): string | null {
  if (!html) return null;
  const s = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s === '' ? null : s.slice(0, 200);
}

const dropQuery = (u: string) => u.split('?')[0]!;

export function parseCommonsPage(page: CommonsPage): CommonsImage | null {
  const info = page.imageinfo?.[0];
  if (page.missing || !info) return null;
  if (info.mime && !/^image\/(jpeg|png)$/.test(info.mime)) return null;
  const meta = info.extmetadata ?? {};
  const license = acceptedLicense(meta.LicenseShortName?.value);
  if (!license) return null;
  const file = page.title.replace(/^File:/, '');
  return {
    file,
    heroUrl: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=1280`,
    thumbUrl: info.thumburl ? dropQuery(info.thumburl) : null,
    sourceUrl: info.descriptionurl,
    author: stripHtml(meta.Artist?.value) ?? stripHtml(meta.Credit?.value),
    license,
    licenseUrl: meta.LicenseUrl?.value ?? null,
    featured: (page.categories ?? []).some((c) => QUALITY_CATEGORIES.includes(c.title)),
  };
}
