import { eq } from 'drizzle-orm';
import { useCallback, useEffect } from 'react';

import { useJournal } from '@/db/DataProvider';
import { setting } from '@/db/journal/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { DEVICE_KEYS } from '@/features/backup/repo';

import { setDevOn } from './devMode';

/** Switches developer mode and remembers it on this device. */
export function useSetDevMode(): (on: boolean) => void {
  const db = useJournal();
  return useCallback(
    (on: boolean) => {
      setDevOn(on);
      const value = on ? '1' : '0';
      db.insert(setting)
        .values({ key: DEVICE_KEYS.dev, value })
        .onConflictDoUpdate({ target: setting.key, set: { value } })
        // Not remembered: it still holds for this session.
        .then(undefined, () => undefined);
    },
    [db],
  );
}

export function useRememberedDevMode(): void {
  const db = useJournal();
  const { data } = useLiveQuery(db.select().from(setting).where(eq(setting.key, DEVICE_KEYS.dev)));
  const value = data[0]?.value;
  useEffect(() => {
    if (value != null) setDevOn(value === '1');
  }, [value]);
}
