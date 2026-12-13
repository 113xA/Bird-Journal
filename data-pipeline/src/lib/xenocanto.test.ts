import { licenseFromUrl, pickVoices, type XcRecording } from './xenocanto.ts';

describe('licenseFromUrl', () => {
  it('reads Creative Commons URLs', () => {
    expect(licenseFromUrl('//creativecommons.org/licenses/by-nc-sa/4.0/')).toBe('CC BY-NC-SA 4.0');
    expect(licenseFromUrl('//creativecommons.org/licenses/by-sa/3.0/')).toBe('CC BY-SA 3.0');
    expect(licenseFromUrl('//creativecommons.org/publicdomain/zero/1.0/')).toBe('CC0');
    expect(licenseFromUrl('nope')).toBeNull();
  });
});

describe('pickVoices', () => {
  const rec = (id: string, type: string, q: string, extra: Partial<XcRecording> = {}) => ({
    id,
    type,
    q,
    rec: 'Ana',
    url: `//xeno-canto.org/${id}`,
    file: `https://xeno-canto.org/${id}/download`,
    lic: '//creativecommons.org/licenses/by-nc-sa/4.0/',
    ...extra,
  });

  it('takes the best song and the best call', () => {
    const v = pickVoices([
      rec('1', 'song', 'B'),
      rec('2', 'call', 'C'),
      rec('3', 'song', 'A'),
      rec('4', 'alarm call, call', 'A'),
    ]);
    expect(v.map((x) => [x.role, x.id])).toEqual([
      ['song', 'xc:3'],
      ['call', 'xc:4'],
    ]);
    expect(v[0]).toMatchObject({
      pageUrl: 'https://xeno-canto.org/3',
      license: 'CC BY-NC-SA 4.0',
      isNc: true,
      recordist: 'Ana',
    });
  });

  it('skips redacted recordings and does not reuse one recording twice', () => {
    const v = pickVoices([
      rec('1', 'song', 'A', { _meta: { redacted_fields: {} } }),
      rec('2', 'song, call', 'A'),
    ]);
    expect(v.map((x) => [x.role, x.id])).toEqual([['song', 'xc:2']]);
  });
});
