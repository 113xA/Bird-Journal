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
  getRegion: () => Promise.resolve({ nameFr: 'Li\u00e8ge', nameEn: 'Li\u00e8ge' }),
}));
jest.mock('@/features/journal/repo', () => ({
  activeSites: () => Promise.resolve([{ id: 's1', name: 'My garden', lat: 50.6, lon: 5.5 }]),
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
