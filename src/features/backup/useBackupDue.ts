import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';

import { useJournal } from '@/db/DataProvider';
import { setting } from '@/db/journal/schema';
import { LAST_EXPORT_KEY, backupDue } from '@/domain/backup/reminder';

import { storageCanBeEvicted } from './files';

/** Web only: true when the journal holds changes no export covers. */
export function useBackupDue(observations: readonly { updatedAt: string }[]): boolean {
  const db = useJournal();
  const { data } = useLiveQuery(db.select().from(setting).where(eq(setting.key, LAST_EXPORT_KEY)));
  if (!storageCanBeEvicted) return false;
  let lastChange: string | undefined;
  for (const o of observations)
    if (!lastChange || o.updatedAt > lastChange) lastChange = o.updatedAt;
  return backupDue(data[0]?.value, lastChange, new Date());
}
