import { eq } from 'drizzle-orm';
import { useCallback } from 'react';

import { useJournal } from '@/db/DataProvider';
import { setting } from '@/db/journal/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { DEVICE_KEYS } from '@/features/backup/repo';

import { switchSound } from './soundSwitch';

/** Whether this device makes sounds: off until someone asks for them. */
export function useSound(): [on: boolean, set: (on: boolean) => void] {
  const db = useJournal();
  const { data } = useLiveQuery(
    db.select().from(setting).where(eq(setting.key, DEVICE_KEYS.sound)),
  );
  const set = useCallback(
    (on: boolean) => {
      switchSound(on);
      const value = on ? '1' : '0';
      db.insert(setting)
        .values({ key: DEVICE_KEYS.sound, value })
        .onConflictDoUpdate({ target: setting.key, set: { value } })
        // Not saved: the switch stays where it was.
        .then(undefined, () => switchSound(!on));
    },
    [db],
  );
  return [data[0]?.value === '1', set];
}
