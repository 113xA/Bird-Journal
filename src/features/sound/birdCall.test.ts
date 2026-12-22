import type { Media } from '@/db/reference/types';

import { awake, pickCall } from './birdCall';

jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn() }));

const media = (id: string, kind: Media['kind'], role: string) => ({ id, kind, role }) as Media;

it('plays the call, else the song, never a picture', () => {
  const photo = media('p', 'image', 'hero');
  const song = media('s', 'audio', 'song');
  const call = media('c', 'audio', 'call');
  expect(pickCall([photo, song, call])).toBe(call);
  expect(pickCall([photo, song])).toBe(song);
  expect(pickCall([photo])).toBeNull();
});

it('leaves the night to the owls and nightjars', () => {
  const owl = { orderSci: 'Strigiformes' };
  const robin = { orderSci: 'Passeriformes' };
  expect(awake([owl, robin], true)).toEqual([owl]);
  expect(awake([owl, robin], false)).toEqual([robin]);
});
