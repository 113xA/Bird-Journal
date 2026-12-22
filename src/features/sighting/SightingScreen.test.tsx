import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import * as repo from '@/features/journal/repo';
import i18n from '@/i18n';

import { SightingScreen } from './SightingScreen';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: () => mockBack() },
  useLocalSearchParams: () => ({ id: 'o1' }),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/db/DataProvider', () => ({ useJournal: () => mockDb, useReference: () => mockDb }));
const mockDb = {};
jest.mock('@/db/reference/queries', () => ({
  getTaxon: () =>
    Promise.resolve({
      id: 'robin',
      sci: 'Erithacus rubecula',
      nameFr: 'Rougegorge familier',
      nameEn: 'European Robin',
      rank: 'species',
      parentId: null,
    }),
  getRegion: (_db: unknown, id: string) =>
    Promise.resolve(
      id === 'FR'
        ? { nameFr: 'France', nameEn: 'France', parentId: 'EU' }
        : { nameFr: 'Li\u00e8ge', nameEn: 'Li\u00e8ge', parentId: 'EU' },
    ),
}));
jest.mock('@/db/reference/birdList', () => ({
  listCountries: () => Promise.resolve([{ id: 'FR', nameFr: 'France', nameEn: 'France' }]),
}));
jest.mock('@/db/reference/locate', () => ({
  locate: () =>
    Promise.resolve({ continentId: 'EU', countryId: 'NL', admin1Id: null, admin2Id: null }),
}));
jest.mock('@/features/observe/BirdPicker', () => ({
  BirdPicker: ({ onPick }: { onPick: (bird: object) => void }) => {
    const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
    const wren = { id: 'wren', sci: 'Troglodytes', nameEn: 'Wren', rank: 'species' };
    return <Text onPress={() => onPick(wren)}>pick the wren</Text>;
  },
}));
jest.mock('@/features/journal/repo', () => ({
  activeSites: () =>
    Promise.resolve([
      { id: 's1', name: 'My garden', lat: 50.6, lon: 5.5 },
      { id: 's9', name: 'The marsh', lat: 52.4, lon: 5.4 },
    ]),
  observationById: () =>
    Promise.resolve([
      {
        id: 'o1',
        taxonId: 'robin',
        observedAt: '2026-05-01T08:12:00+02:00',
        lat: 50.6,
        lon: 5.5,
        accuracyM: 10,
        siteId: 's1',
        countryId: 'BE',
        admin1Id: null,
        admin2Id: null,
        count: 12,
        certainty: 'certain',
        heardOnly: false,
        isEscape: false,
        notes: null,
      },
    ]),
  photosOf: () => Promise.resolve([]),
  savePhotos: jest.fn(() => Promise.resolve()),
  siteFor: jest.fn(() => Promise.resolve('s2')),
  softDelete: jest.fn(() => Promise.resolve()),
  updateObservation: jest.fn(() => Promise.resolve()),
}));

describe('SightingScreen', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(() => jest.clearAllMocks());

  it('saves an untouched sighting without changing its time, count or site', async () => {
    await render(<SightingScreen />);
    await fireEvent.press(await screen.findByText('Save changes'));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(repo.updateObservation).toHaveBeenCalledWith(
      mockDb,
      'o1',
      expect.objectContaining({
        observedAt: '2026-05-01T08:12:00+02:00',
        notes: null,
        siteId: 's1',
      }),
    );
    // An imported number has no field here, and stays.
    expect(jest.mocked(repo.updateObservation).mock.calls[0]?.[2]).not.toHaveProperty('count');
    expect(repo.siteFor).not.toHaveBeenCalled();
  });

  const saved = async () => {
    await fireEvent.press(await screen.findByText('Save changes'));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    return jest.mocked(repo.updateObservation).mock.calls[0]?.[2];
  };

  it('puts another bird right and leaves the place alone', async () => {
    await render(<SightingScreen />);
    await fireEvent.press(await screen.findByLabelText('Change the bird'));
    await fireEvent.press(screen.getByText('pick the wren'));
    await screen.findByText('Wren');
    const patch = await saved();
    expect(patch).toMatchObject({ taxonId: 'wren', siteId: 's1' });
    expect(patch).not.toHaveProperty('lat');
  });

  it('moves a sighting to a known site, with its position', async () => {
    await render(<SightingScreen />);
    await fireEvent.press(await screen.findByLabelText('Change the place'));
    await fireEvent.press(await screen.findByText('The marsh'));
    await screen.findByDisplayValue('The marsh');
    const patch = await saved();
    expect(patch).toMatchObject({ siteId: 's9', lat: 52.4, lon: 5.4, countryId: 'NL' });
    expect(patch).not.toHaveProperty('taxonId');
    expect(repo.siteFor).not.toHaveBeenCalled();
  });

  it('moves a sighting to a country, without a position', async () => {
    await render(<SightingScreen />);
    await fireEvent.press(await screen.findByLabelText('Change the place'));
    await fireEvent.press(await screen.findByText('France'));
    await waitFor(() => expect(screen.queryByDisplayValue('My garden')).toBeNull());
    expect(await saved()).toMatchObject({
      siteId: null,
      lat: null,
      lon: null,
      accuracyM: null,
      countryId: 'FR',
      continentId: 'EU',
      admin1Id: null,
    });
  });

  it('leaves the photos alone when saving the sighting fails', async () => {
    jest.mocked(repo.updateObservation).mockRejectedValueOnce(new Error('disk full'));
    await render(<SightingScreen />);
    await fireEvent.press(await screen.findByText('Save changes'));
    await screen.findByRole('alert');
    expect(repo.savePhotos).not.toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('deletes only after a second, explicit press, with the photos', async () => {
    await render(<SightingScreen />);
    await fireEvent.press(await screen.findByText('Delete sighting'));
    expect(screen.getByText('Delete this sighting and its photos?')).toBeTruthy();
    expect(repo.softDelete).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Delete sighting'));
    await waitFor(() => expect(repo.softDelete).toHaveBeenCalledWith(mockDb, 'o1'));
    expect(repo.savePhotos).toHaveBeenCalledWith(mockDb, 'o1', []);
  });
});
