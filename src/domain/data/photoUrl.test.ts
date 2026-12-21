import { smallPhotoUrl } from './photoUrl';

describe('smallPhotoUrl', () => {
  it('knows the hosts photos come from', () => {
    expect(
      smallPhotoUrl('https://commons.wikimedia.org/wiki/Special:FilePath/Emu%201.jpg?width=1280'),
    ).toBe('https://commons.wikimedia.org/wiki/Special:FilePath/Emu%201.jpg?width=120');
    expect(
      smallPhotoUrl('https://inaturalist-open-data.s3.amazonaws.com/photos/3/large.jpeg'),
    ).toBe('https://inaturalist-open-data.s3.amazonaws.com/photos/3/small.jpeg');
    expect(smallPhotoUrl('https://example.org/a.jpg')).toBeNull();
  });
});
