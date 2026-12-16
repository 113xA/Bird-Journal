import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';

import { GoalsSection } from './GoalsSection';

const mockAdd = jest.fn(() => Promise.resolve('g2'));
const mockRemove = jest.fn(() => Promise.resolve());
const mockGoals = [{ id: 'g1', target: 2, year: null, regionId: 'BE' }];
jest.mock('./repo', () => ({
  activeGoals: () => null,
  addGoal: (...a: unknown[]) => mockAdd(...(a as [])),
  removeGoal: (...a: unknown[]) => mockRemove(...(a as [])),
}));
jest.mock('drizzle-orm/expo-sqlite', () => ({ useLiveQuery: () => ({ data: mockGoals }) }));
jest.mock('@/db/DataProvider', () => ({ useJournal: () => ({}) }));
jest.mock('@/features/places/useRegionNames', () => ({
  useRegionNames: () => new Map([['BE', 'Belgique']]),
}));

const base = {
  certainty: 'certain' as const,
  isEscape: false,
  deletedAt: null,
  admin1Id: null,
  admin2Id: null,
};
const sightings = [
  {
    ...base,
    id: '1',
    taxonId: 'a',
    observedAt: '2026-01-01T08:00',
    continentId: 'C-EU',
    countryId: 'BE',
  },
  {
    ...base,
    id: '2',
    taxonId: 'b',
    observedAt: '2026-01-02T08:00',
    continentId: 'C-EU',
    countryId: 'BE',
  },
];
const lookup = () => ({ rank: 'species', parentId: null });

beforeAll(() => i18n.changeLanguage('fr'));

describe('GoalsSection', () => {
  it('shows progress for each goal', async () => {
    await render(<GoalsSection sightings={sightings} lookup={lookup} />);
    expect(screen.getByText('2 espèces : Belgique')).toBeTruthy();
    expect(screen.getByText('Atteint : 2 espèces')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Supprimer l’objectif : 2 espèces : Belgique'));
    expect(mockRemove).toHaveBeenCalledWith({}, 'g1');
  });

  it('adds a goal only with a valid number', async () => {
    await render(<GoalsSection sightings={sightings} lookup={lookup} />);
    await fireEvent.press(screen.getByText('Ajouter un objectif'));
    const input = screen.getByLabelText('Nombre d’espèces');
    await fireEvent.changeText(input, '0');
    expect(screen.getByText('Entrez un nombre entier entre 1 et 20 000.')).toBeTruthy();
    await fireEvent.changeText(input, '150');
    await fireEvent.press(screen.getByText('Toute la vie'));
    await fireEvent.press(screen.getByText('Belgique'));
    await fireEvent.press(screen.getByText('Enregistrer l’objectif'));
    expect(mockAdd).toHaveBeenCalledWith({}, { target: 150, year: null, regionId: 'BE' });
  });
});
