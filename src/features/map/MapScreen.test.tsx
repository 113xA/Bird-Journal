import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import type { SightingsMapProps } from './SightingsMap.types';

import { MapScreen } from './MapScreen';

const mockMapProps: SightingsMapProps[] = [];
jest.mock('./SightingsMap', () => ({
  SightingsMap: (p: SightingsMapProps) => {
    mockMapProps.push(p);
    return null;
  },
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), setParams: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/features/places/useRegionNames', () => ({
  useRegionNames: () =>
    new Map([
      ['BE', 'Belgium'],
      ['FR', 'France'],
    ]),
}));
jest.mock('@/features/species/useTaxa', () => ({ useTaxa: () => new Map() }));

const mockObs = (id: string, observedAt: string, lat: number | null, lon: number | null) => ({
  id,
  taxonId: 'robin',
  observedAt,
  lat,
  lon,
  countryId: lon === 4.35 ? 'BE' : 'FR',
  certainty: 'certain' as const,
  isEscape: false,
  deletedAt: null,
});
const mockObservations = [
  mockObs('a', '2025-05-01T08:00:00+02:00', 50.8, 4.35),
  mockObs('b', '2026-05-01T08:00:00+02:00', 48.85, 2.35),
  mockObs('c', '2026-06-01T08:00:00+02:00', null, null),
];
jest.mock('@/features/journal/useLifeList', () => ({
  useLifeList: () => ({
    observations: mockObservations,
    taxa: new Map([['robin', { rank: 'species', parentId: null }]]),
    list: [{ ring: 1, speciesId: 'robin', first: mockObservations[0], count: 2 }],
  }),
}));

describe('MapScreen', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('maps located sightings, marks the lifer, and filters by year', async () => {
    await render(<MapScreen />);
    let last = mockMapProps.at(-1)!;
    expect(last.points.features.map((f) => [f.id, f.properties.lifer])).toEqual([
      ['a', true],
      ['b', false],
    ]);
    expect(last.frame).not.toBeNull();
    expect(screen.getByText('2 sightings with a location')).toBeTruthy();

    await fireEvent.press(screen.getByText('2026'));
    last = mockMapProps.at(-1)!;
    expect(last.points.features.map((f) => f.id)).toEqual(['b']);
    expect(screen.getByText('1 sighting with a location')).toBeTruthy();
  });

  it('filters by country', async () => {
    await render(<MapScreen />);
    await fireEvent.press(screen.getByText('Belgium'));
    expect(mockMapProps.at(-1)!.points.features.map((f) => f.id)).toEqual(['a']);
  });
});
