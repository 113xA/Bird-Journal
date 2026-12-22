import { act, fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';

import { ImportScreen } from './ImportScreen';

const mockPick = jest.fn();
const mockReview = jest.fn();
const mockRun = jest.fn(() => Promise.resolve(1));
const mockSave = jest.fn(() => Promise.resolve());
const mockDb = {};
jest.mock('expo-router', () => ({ router: {}, useFocusEffect: () => undefined }));
jest.mock('@/db/DataProvider', () => ({ useJournal: () => mockDb, useReference: () => mockDb }));
jest.mock('@/features/backup/files', () => ({ pickTable: () => mockPick() }));
jest.mock('./ImportHistory', () => ({ ImportHistory: () => null }));
jest.mock('./MatchedNames', () => ({ MatchedNames: () => null, MatchPicker: () => null }));
jest.mock('@/features/observe/SpeciesPicker', () => ({ SpeciesPicker: () => null }));
jest.mock('./importFile', () => {
  const { isUsable, readTable } = jest.requireActual('@/domain/exchange/formats');
  const { parseDelimited } = jest.requireActual('@/domain/exchange/csv');
  return {
    ImportError: class extends Error {},
    isUsable,
    openTable: (text: string) => readTable(parseDelimited(text)),
    reviewImport: (...a: unknown[]) => mockReview(...a),
    runImport: (...a: unknown[]) => mockRun(...(a as [])),
    saveMapping: (...a: unknown[]) => mockSave(...(a as [])),
    suggestFor: () =>
      Promise.resolve([{ id: 'bleue', sci: 'Cyanistes caeruleus', nameFr: 'Mésange bleue' }]),
  };
});

const row = {
  line: 2,
  sci: 'Turdus merula',
  name: null,
  observedAt: '2026-05-01',
  lat: 50,
  lon: 5,
  count: 2,
  place: null,
};
const review = {
  file: {
    origin: 'ebird',
    rows: [],
    skipped: [{ line: 3, reason: 'absence', text: '' }],
    severalObservers: false,
  },
  plan: {
    fresh: [row],
    duplicates: [{ ...row, line: 4 }],
    unmatched: [{ key: 'Parus caeruleus', sci: 'Parus caeruleus', name: null, rows: 3 }],
  },
};

beforeAll(() => i18n.changeLanguage('fr'));
beforeEach(() => {
  jest.clearAllMocks();
  mockReview.mockResolvedValue(review);
});

const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.press(await screen.findByRole('button', { name }));
  });
};

describe('ImportScreen', () => {
  it('shows what was understood, then imports on confirmation', async () => {
    mockPick.mockResolvedValue({ name: 'a.csv', bytes: 'Scientific Name,Date\nTurdus merula,x' });
    await render(<ImportScreen />);
    await press('Choisir un fichier');
    expect(await screen.findByText('1 nouvelle observation')).toBeTruthy();
    expect(screen.getByText('1 doublon')).toBeTruthy();
    expect(screen.getByText('Effectif zéro (espèce non vue) : 1')).toBeTruthy();
    expect(mockRun).not.toHaveBeenCalled();
    await press('Importer 1 observation');
    expect(await screen.findByText('1 observation importée.')).toBeTruthy();
  });

  it('remembers the species chosen for an unknown name', async () => {
    mockPick.mockResolvedValue({ name: 'a.csv', bytes: 'Scientific Name,Date\nParus x,x' });
    await render(<ImportScreen />);
    await press('Choisir un fichier');
    await press('Mésange bleue (Cyanistes caeruleus)');
    expect(mockSave).toHaveBeenCalledWith(mockDb, 'other', 'Parus caeruleus', 'bleue');
  });

  it('asks which column is which when the file is unknown', async () => {
    mockPick.mockResolvedValue({ name: 'a.csv', bytes: 'what,when\nPica pica,2026-05-01' });
    await render(<ImportScreen />);
    await press('Choisir un fichier');
    expect(await screen.findByText('Quelles colonnes contiennent quoi ?')).toBeTruthy();
    expect(mockReview).not.toHaveBeenCalled();
  });
});
