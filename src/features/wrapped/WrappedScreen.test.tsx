import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Wrapped } from '@/domain/wrapped/wrapped';
import i18n from '@/i18n';

import { slidesFor } from './Slides';
import { WrappedScreen } from './WrappedScreen';

const mockShare = jest.fn((_view: unknown, _name: string) => Promise.resolve());
const mockBack = jest.fn();
const mockWrapped: Wrapped = {
  year: 2026,
  species: 3,
  sightings: 5,
  days: 1,
  lifers: [{ speciesId: 'wryneck', at: '2026-05-10T07:00' }],
  firstBird: { speciesId: 'wryneck', at: '2026-05-10T07:00' },
  topFamily: null,
  rarest: {
    speciesId: 'wryneck',
    rarity: { score: 80, reason: 'scarcity', status: 'vagrant', homeId: null, homeKm: null },
    countryId: 'BE',
    at: '2026-05-10T07:00',
  },
  months: [0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0],
  bestMonth: 4,
  bestDay: { date: '2026-05-10', species: 3 },
  mostSeen: null,
  countries: 1,
  topCountry: { countryId: 'BE', species: 3 },
  badges: [],
};
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: () => mockBack(), replace: jest.fn() },
  useLocalSearchParams: () => ({ year: '2026' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
const mockDb = {}; // stable: a new object per render would reload the photo forever
jest.mock('@/db/DataProvider', () => ({ useReference: () => mockDb }));
jest.mock('@/db/reference/profile', () => ({ loadProfile: () => Promise.resolve({ media: [] }) }));
jest.mock('@/features/places/useRegionNames', () => ({
  useRegionNames: () => new Map([['BE', 'Belgique']]),
}));
jest.mock('./useWrapped', () => ({
  useWrapped: () => ({
    wrapped: mockWrapped,
    years: [2026],
    lookup: () => ({ sci: 'Jynx torquilla', nameFr: 'Torcol fourmilier', nameEn: 'Wryneck' }),
  }),
}));
jest.mock('./shareImage', () => ({
  shareCard: (view: unknown, name: string) => mockShare(view, name),
  warmUpShare: () => undefined,
}));

beforeAll(() => i18n.changeLanguage('fr'));

describe('Wrapped', () => {
  it('skips the slides that have nothing to show', () => {
    expect(slidesFor(mockWrapped)).toEqual([
      'intro',
      'lifers',
      'rarest',
      'months',
      'places',
      'card',
    ]);
    expect(
      slidesFor({ ...mockWrapped, lifers: [], rarest: null, countries: 0, topCountry: null }),
    ).toEqual(['intro', 'months', 'card']);
  });

  it('walks through the year and shares the card', async () => {
    await render(<WrappedScreen />);
    expect(screen.getByText('3 espèces')).toBeTruthy();
    const next = async () => fireEvent.press(screen.getByText('Suivant'));
    await next();
    expect(screen.getByText(/^La première : Torcol fourmilier/)).toBeTruthy();
    await next();
    expect(screen.getByText('Rareté 80 : Presque jamais observé (Belgique)')).toBeTruthy();
    await next();
    expect(screen.getByText('Mois record : mai, 3 espèces')).toBeTruthy();
    await next();
    await next();
    expect(screen.getByText('jour dehors')).toBeTruthy();
    await fireEvent.press(screen.getByText('Partager l’image'));
    expect(mockShare).toHaveBeenCalledWith(expect.anything(), 'bird-journal-2026');
    await fireEvent.press(screen.getByText('Terminer'));
    expect(mockBack).toHaveBeenCalled();
  });
});
