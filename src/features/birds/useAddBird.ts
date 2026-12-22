import type { SQLiteDatabase } from 'expo-sqlite';
import { type Dispatch, type SetStateAction, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useJournal } from '@/db/DataProvider';
import { softDelete } from '@/features/journal/repo';
import { playCall } from '@/features/sound/birdCall';
import { playEffect } from '@/features/sound/effects';
import { useSound } from '@/features/sound/useSound';

import { saveTick, type Tick } from './tick';

export interface Notice {
  text: string;
  undo: () => Promise<void>;
  /** The sighting to edit, when one was added. */
  id?: string;
}

/**
 * Saves a tick and says so, with a way back. With sounds on the bird calls, and the notice names
 * who recorded it. `saved` runs in between.
 */
export function useAddBird(
  ref: SQLiteDatabase,
  setNotice: Dispatch<SetStateAction<Notice | null>>,
): (
  bird: { id: string; name: string },
  tick: Omit<Tick, 'speciesId'>,
  saved: () => void,
) => Promise<void> {
  const { t } = useTranslation();
  const journal = useJournal();
  const [sound] = useSound();
  return useCallback(
    async (bird, tick, saved) => {
      const id = await saveTick(journal, ref, { ...tick, speciesId: bird.id });
      saved();
      playEffect('add');
      const added: Notice = {
        text: t('birds.added', { name: bird.name }),
        undo: () => softDelete(journal, id),
        id,
      };
      setNotice(added);
      if (!sound) return;
      const call = await playCall(ref, bird.id);
      if (!call) return;
      const by = t('species.recordedBy', {
        author: call.author ?? t('common.notAvailable'),
        license: call.license,
      });
      // Only while that notice is still there.
      setNotice((now) => (now === added ? { ...added, text: `${added.text} ♪ ${by}` } : now));
    },
    [journal, ref, setNotice, sound, t],
  );
}
