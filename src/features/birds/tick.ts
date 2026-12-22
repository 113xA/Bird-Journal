import type { SQLiteDatabase } from 'expo-sqlite';

import type { JournalDb } from '@/db/journal/client';
import { requestPersistentStorage } from '@/features/backup/files';
import { UNDATED } from '@/domain/lifelist/lifelist';
import { addObservation, localIso } from '@/features/journal/repo';
import type { Fix } from '@/features/observe/useLocation';
import { levelsOf } from '@/features/sighting/place';

/** When and where a ticked bird was seen. Only a bird seen now gets the current position. */
export type Seen =
  | { when: 'now'; fix: Fix | null }
  | { when: 'day'; day: string; countryId: string | null }
  | { when: 'unknown'; countryId: string | null };

export interface Tick {
  speciesId: string;
  seen: Seen;
  heardOnly: boolean;
}

/** Saves a ticked bird as a sighting and returns its id. */
export async function saveTick(
  journal: JournalDb,
  ref: SQLiteDatabase,
  { speciesId, seen, heardOnly }: Tick,
): Promise<string> {
  void requestPersistentStorage();
  const fix = seen.when === 'now' ? seen.fix : null;
  return addObservation(journal, {
    taxonId: speciesId,
    observedAt:
      seen.when === 'now' ? localIso(new Date()) : seen.when === 'day' ? seen.day : UNDATED,
    lat: fix?.lat ?? null,
    lon: fix?.lon ?? null,
    accuracyM: fix?.accuracyM ?? null,
    ...(await levelsOf(ref, fix, seen.when === 'now' ? null : seen.countryId)),
    count: null,
    countPresent: true,
    certainty: 'certain',
    heardOnly,
    isEscape: false,
  });
}
