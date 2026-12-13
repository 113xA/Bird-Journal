import { acceptedLicense, parseCommonsPage, stripHtml } from './commons.ts';

describe('acceptedLicense', () => {
  it('keeps free licenses', () => {
    expect(acceptedLicense('CC BY-SA 4.0')).toBe('CC BY-SA 4.0');
    expect(acceptedLicense('CC BY 2.0')).toBe('CC BY 2.0');
    expect(acceptedLicense('CC0')).toBe('CC0');
    expect(acceptedLicense('Public domain')).toBe('Public domain');
  });
  it('rejects NC, ND and unknown', () => {
    expect(acceptedLicense('CC BY-NC 4.0')).toBeNull();
    expect(acceptedLicense('CC BY-ND 2.0')).toBeNull();
    expect(acceptedLicense('GFDL')).toBeNull();
    expect(acceptedLicense(undefined)).toBeNull();
  });
});

describe('stripHtml', () => {
  it('extracts the author name', () => {
    expect(stripHtml('<div class="fn"><a href="//x">Roger &amp; Co</a></div>')).toBe('Roger & Co');
    expect(stripHtml('')).toBeNull();
  });
});

describe('parseCommonsPage', () => {
  const page = {
    title: 'File:Pic noir.jpg',
    imageinfo: [
      {
        thumburl: 'https://upload.wikimedia.org/thumb/120px-Pic_noir.jpg?utm_source=x',
        url: 'https://upload.wikimedia.org/Pic_noir.jpg',
        descriptionurl: 'https://commons.wikimedia.org/wiki/File:Pic_noir.jpg',
        mime: 'image/jpeg',
        extmetadata: {
          Artist: { value: '<a>Ana</a>' },
          LicenseShortName: { value: 'CC BY-SA 4.0' },
          LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
        },
      },
    ],
    categories: [{ title: 'Category:Quality images' }],
  };

  it('builds a media record', () => {
    expect(parseCommonsPage(page)).toEqual({
      file: 'Pic noir.jpg',
      heroUrl: 'https://commons.wikimedia.org/wiki/Special:FilePath/Pic%20noir.jpg?width=1280',
      thumbUrl: 'https://upload.wikimedia.org/thumb/120px-Pic_noir.jpg',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pic_noir.jpg',
      author: 'Ana',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
      featured: true,
    });
  });

  it('skips missing files, non-images and non-free licenses', () => {
    expect(parseCommonsPage({ title: 'File:x.jpg', missing: true })).toBeNull();
    const svg = { ...page, imageinfo: [{ ...page.imageinfo[0]!, mime: 'image/svg+xml' }] };
    expect(parseCommonsPage(svg)).toBeNull();
    const nc = {
      ...page,
      imageinfo: [
        {
          ...page.imageinfo[0]!,
          extmetadata: { LicenseShortName: { value: 'CC BY-NC 2.0' } },
        },
      ],
    };
    expect(parseCommonsPage(nc)).toBeNull();
  });
});

describe('decodeEntities', () => {
  it('decodes numeric and named entities', () => {
    expect(stripHtml('<a>Andr&#233; K&ouml;nig &#x263A;</a>')).toBe('André König ☺');
  });
});
