import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';

import { BirdsScreen } from './BirdsScreen';
import { saveTick } from './tick';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (p: unknown) => mockPush(p) } }));
jest.mock('@/db/DataProvider', () => ({ useJournal: () => ({}) }));
jest.mock('@/features/species/Thumb', () => ({ Thumb: () => null }));
jest.mock('@/features/journal/repo', () => ({
  softDelete: jest.fn(async () => undefined),
  restore: jest.fn(async () => undefined),
  observationById: jest.fn(async () => []),
}));
jest.mock('./tick', () => ({ saveTick: jest.fn(async () => 'obs-new') }));
let mockSound = false;
const mockPlayCall = jest.fn(async () => ({ author: 'Ana Ruiz', license: 'CC BY 4.0' }));
jest.mock('@/features/sound/useSound', () => ({ useSound: () => [mockSound, jest.fn()] }));
jest.mock('@/features/sound/birdCall', () => ({ playCall: () => mockPlayCall() }));

const birds = [
  {
    id: 'wryneck',
    sci: 'Jynx torquilla',
    nameFr: 'Torcol fourmilier',
    nameEn: 'Eurasian Wryneck',
    familyFr: null,
    familyEn: null,
    rarity: 80,
    homeId: null,
    homeKm: null,
  },
  {
    id: 'robin',
    sci: 'Erithacus rubecula',
    nameFr: 'Rougegorge familier',
    nameEn: 'European Robin',
    familyFr: null,
    familyEn: null,
    rarity: 0,
    homeId: null,
    homeKm: null,
  },
  {
    id: 'owl',
    sci: 'Strix aluco',
    nameFr: 'Chouette hulotte',
    nameEn: 'Tawny Owl',
    familyFr: null,
    familyEn: null,
    rarity: 50,
    homeId: null,
    homeKm: null,
  },
];

const seen = new Map([
  ['robin', ['obs-r']],
  ['wryneck', ['w1', 'w2']],
]);

// Stands in for useBirds: the list is fixed, so the tests only read the screen's own logic.
jest.mock('./useBirds', () => {
  const { useState } = jest.requireActual<typeof import('react')>('react');
  return {
    useBirds: () => ({
      birds: mockBirds,
      seen: mockSeen,
      seenIds: new Set(mockSeen.keys()),
      scoreOf: (b: { rarity: number | null }) => b.rarity,
      lang: 'en',
      countryNames: mockCountries,
      listName: (c: string) => mockCountries.get(c) ?? 'Belgique',
      countryId: 'BE',
      hasNeighbors: false,
      fix: null,
      ref: {},
    }),
    useNotice: () => useState(null),
  };
});

// Read by the mock factory above at render time.
const mockBirds = birds;
const mockSeen = seen;
const mockCountries = new Map([
  ['BE', 'Belgique'],
  ['PE', 'Pérou'],
]);

beforeAll(() => i18n.changeLanguage('en'));

describe('BirdsScreen', () => {
  it('shows the count of seen birds and the species total', async () => {
    await render(<BirdsScreen />);
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('of 3 species')).toBeTruthy();
  });

  it('filters the list to the seen birds', async () => {
    await render(<BirdsScreen />);
    expect(screen.getByText('Tawny Owl')).toBeTruthy();
    expect(screen.queryByText('Seen')).toBeNull();
    await fireEvent.press(screen.getByText('Filters'));
    await fireEvent.press(screen.getByText('Seen'));
    expect(screen.queryByText('Tawny Owl')).toBeNull();
    expect(screen.getByText('Eurasian Wryneck')).toBeTruthy();
    expect(screen.getByText('European Robin')).toBeTruthy();
  });

  it('ticking a bird saves it as seen now and shows the undo notice', async () => {
    await render(<BirdsScreen />);
    await fireEvent.press(screen.getByLabelText('Tick Tawny Owl'));
    await fireEvent.press(screen.getByText('Confirm'));
    expect(saveTick).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ speciesId: 'owl', seen: expect.objectContaining({ when: 'now' }) }),
    );
    expect(screen.getByText('Tawny Owl is on your list')).toBeTruthy();
    expect(screen.getByText('Undo')).toBeTruthy();
    expect(mockPlayCall).not.toHaveBeenCalled();
  });

  it('plays the call of a ticked bird and names its author, only with sounds on', async () => {
    mockSound = true;
    await render(<BirdsScreen />);
    await fireEvent.press(screen.getByLabelText('Tick Tawny Owl'));
    await fireEvent.press(screen.getByText('Confirm'));
    expect(await screen.findByText(/Ana Ruiz, CC BY 4.0/)).toBeTruthy();
    expect(mockPlayCall).toHaveBeenCalledTimes(1);
    mockSound = false;
  });

  it('shows the list of another country, found without its accents', async () => {
    await render(<BirdsScreen />);
    await fireEvent.press(screen.getByText('Another country…'));
    await fireEvent.changeText(screen.getByLabelText('Search a country'), 'perou');
    await fireEvent.press(screen.getByText('Pérou'));
    expect(screen.queryByLabelText('Search a country')).toBeNull();
    expect(screen.getByText('Pérou')).toBeTruthy();
    expect(screen.queryByText('Another country…')).toBeNull();
  });

  it('ticks a bird of another day in the country chosen', async () => {
    await render(<BirdsScreen />);
    await fireEvent.press(screen.getByLabelText('Tick Tawny Owl'));
    await fireEvent.press(screen.getByText('I don’t remember'));
    await fireEvent.press(screen.getByText('Not given'));
    await fireEvent.press(screen.getByText('Pérou'));
    await fireEvent.press(screen.getByText('Confirm'));
    expect(saveTick).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ seen: { when: 'unknown', countryId: 'PE' } }),
    );
  });

  it('a bird with several sightings opens its page', async () => {
    await render(<BirdsScreen />);
    await fireEvent.press(screen.getByLabelText('Eurasian Wryneck, seen 2 times'));
    expect(mockPush).toHaveBeenCalledWith('/species/wryneck');
  });
});
