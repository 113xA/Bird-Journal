import { renderHook } from '@testing-library/react-native';

import { useLifeList } from './useLifeList';

const mockSeen = (id: string, taxonId: string, observedAt: string) => ({
  id,
  taxonId,
  observedAt,
  certainty: 'certain',
  isEscape: false,
  deletedAt: null,
});
const mockObservations = [
  mockSeen('a', 'robin', '2024-03-01'),
  mockSeen('b', 'wren', '2025-04-01'),
  mockSeen('c', 'robin', '2025-05-01'),
];
jest.mock('@/db/DataProvider', () => ({ useJournal: () => null }));
jest.mock('@/db/useLiveQuery', () => ({ useLiveQuery: () => ({ data: mockObservations }) }));
jest.mock('./repo', () => ({ activeObservations: () => null }));
jest.mock('@/features/species/useTaxa', () => {
  const taxa = new Map(['robin', 'wren'].map((id) => [id, { rank: 'species', parentId: null }]));
  return { useTaxa: () => taxa };
});

it('keeps the all-time numbers when a year is chosen', async () => {
  const { result } = await renderHook(() => useLifeList(2025));
  expect(result.current.list.map((e) => [e.speciesId, e.ring, e.first.id])).toEqual([
    ['wren', 2, 'b'],
    ['robin', 1, 'c'],
  ]);
});
