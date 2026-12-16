import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';

import { RaritiesView } from './RaritiesView';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (p: unknown) => mockPush(p) } }));
jest.mock('@/features/places/useRegionNames', () => ({
  ...jest.requireActual('@/features/places/useRegionNames'),
  useRegionNames: () => new Map([['BE', 'Belgique']]),
}));
const mockTaxa: Record<string, { sci: string; nameFr: string; nameEn: string }> = {
  wryneck: { sci: 'Jynx torquilla', nameFr: 'Torcol fourmilier', nameEn: 'Eurasian Wryneck' },
  robin: { sci: 'Erithacus rubecula', nameFr: 'Rougegorge familier', nameEn: 'European Robin' },
};
const sighting = (id: string) => ({
  id,
  taxonId: id,
  observedAt: '2026-05-12T08:00+02:00',
  certainty: 'certain',
  isEscape: false,
  deletedAt: null,
  countryId: 'BE',
});
jest.mock('./useRarity', () => ({
  useRarity: () => ({
    loading: false,
    lookup: (id: string) => mockTaxa[id],
    rare: [
      {
        speciesId: 'wryneck',
        sighting: sighting('wryneck'),
        rarity: { score: 80, factor: 'scarcity', status: 'vagrant', scarcity: 1, iucn: 'LC' },
      },
      {
        speciesId: 'robin',
        sighting: sighting('robin'),
        rarity: { score: 0, factor: 'scarcity', status: 'resident', scarcity: 0, iucn: 'LC' },
      },
    ],
  }),
}));

beforeAll(() => i18n.changeLanguage('fr'));

describe('RaritiesView', () => {
  it('lists species rarest first with the score and the reason', async () => {
    await render(<RaritiesView header={null} />);
    const names = screen.getAllByText(/Torcol|Rougegorge/).map((n) => n.props.children);
    expect(names).toEqual(['Torcol fourmilier', 'Rougegorge familier']);
    expect(screen.getByText('80')).toBeTruthy();
    expect(screen.getByText('Aucune donnée récente en Belgique')).toBeTruthy();
    expect(screen.getByText('Peu observé en Belgique')).toBeTruthy();
  });

  it('opens the species, and explains the score on request', async () => {
    await render(<RaritiesView header={null} />);
    await fireEvent.press(screen.getByLabelText(/^Torcol fourmilier, rareté 80/));
    expect(mockPush).toHaveBeenCalledWith('/species/wryneck');
    expect(screen.queryByText(/50 % rareté des données/)).toBeNull();
    await fireEvent.press(screen.getByText('Comment c’est calculé'));
    expect(screen.getByText(/50 % rareté des données/)).toBeTruthy();
  });
});
