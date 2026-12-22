import { eq } from 'drizzle-orm';
import { addDatabaseChangeListener } from 'expo-sqlite';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useJournal } from '@/db/DataProvider';
import type { JournalDb } from '@/db/journal/client';
import { setting } from '@/db/journal/schema';
import { LAST_EXPORT_KEY } from '@/domain/backup/reminder';
import { journalReleased } from '@/web/oneTab';

import { DriveError, downloadBackup, findBackup, uploadBackup } from './drive';
import {
  driveConfigured,
  driveLinked,
  driveLost,
  driveToken,
  rememberAccount,
  renewDrive,
  signOutOfDrive,
} from './googleAuth';
import { applyMerge, DEVICE_KEYS, readTables } from './repo';
import { syncWithDrive, UnreadableBackup } from './sync';

/** Birds are often ticked one after the other: they go up together once it is quiet. */
const QUIET_MS = 8000;
const RETRY_MS = 60_000;
/** Back after this long, the page may leave for a moment to renew the Google session. */
const AWAY_MS = 5 * 60_000;

export type DriveStatus = 'idle' | 'saving' | 'saved' | 'failed' | 'signedOut' | 'unreadable';

let status: DriveStatus = 'idle';
const watchers = new Set<() => void>();
function setStatus(next: DriveStatus) {
  status = next;
  watchers.forEach((w) => w());
}
export const useDriveStatus = (): DriveStatus =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => watchers.delete(w);
    },
    () => status,
    () => status,
  );

/** Every use of the journal below goes through here: the page may be on its way out. */
function open(db: JournalDb): JournalDb {
  if (journalReleased()) throw new Error('The journal is closed');
  return db;
}
const read = async (db: JournalDb, key: string) =>
  (await open(db).select().from(setting).where(eq(setting.key, key)))[0]?.value ?? null;
const write = async (db: JournalDb, key: string, value: string) => {
  await open(db)
    .insert(setting)
    .values({ key, value })
    .onConflictDoUpdate({ target: setting.key, set: { value } });
};

/** Changes seen since the app opened. */
let changes = 0;
/** They are marked in the journal as not saved yet. */
let marked = false;
/** Something changed while the last save was running. */
let left = false;
let running: Promise<void> | null = null;

/** Saves the journal to Drive now, and adds what other devices saved. One at a time. */
function saveToDrive(db: JournalDb): Promise<void> {
  running ??= save(db).finally(() => {
    running = null;
  });
  return running;
}

/** Saves because the user asked for it: an old Google session is renewed first. */
export async function saveNow(db: JournalDb): Promise<void> {
  await renewDrive();
  if (await driveToken().catch(() => null)) await saveToDrive(db);
  else setStatus(driveLost() ? 'signedOut' : 'failed');
}

async function save(db: JournalDb): Promise<void> {
  try {
    const token = await driveToken();
    // On the web a token that ran out is renewed the next time the app opens.
    if (!token) return setStatus(driveLost() ? 'signedOut' : 'idle');
    setStatus('saving');
    void rememberAccount(token);
    let before = changes;
    const now = new Date().toISOString();
    const { file } = await syncWithDrive(
      {
        read: async () => {
          // After a query: the changes a merge just made are counted by then. They need no new save.
          await read(db, DEVICE_KEYS.seen);
          before = changes;
          return readTables(open(db));
        },
        merge: (plan) => applyMerge(open(db), plan),
      },
      {
        find: () => findBackup(token),
        download: (id) => downloadBackup(token, id),
        upload: (bytes, id) => uploadBackup(token, bytes, id),
      },
      {
        seen: await read(db, DEVICE_KEYS.seen),
        // A journal that was never saved counts as changed.
        dirty: (await read(db, DEVICE_KEYS.dirty)) !== '0',
        now,
      },
    );
    await write(db, DEVICE_KEYS.seen, file.modifiedTime);
    await write(db, LAST_EXPORT_KEY, now);
    left = changes !== before;
    if (!left) {
      marked = false;
      await write(db, DEVICE_KEYS.dirty, '0');
    }
    setStatus('saved');
  } catch (e) {
    if (e instanceof DriveError && e.status === 401) {
      signOutOfDrive();
      setStatus('signedOut');
    } else {
      console.warn('Saving to Drive failed', e);
      setStatus(e instanceof UnreadableBackup ? 'unreadable' : 'failed');
    }
  }
}

/** Saves to Drive by itself, once the user has connected it. */
export function useAutoSave(): void {
  const db = useJournal();
  useEffect(() => {
    if (!driveConfigured) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let leftAt = 0;
    const go = async () => {
      timer = undefined;
      if (!driveLinked() || journalReleased()) return;
      await saveToDrive(db);
      if (status === 'failed') later(RETRY_MS);
      else if (status === 'saved' && left) later(QUIET_MS);
    };
    const later = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => void go(), ms);
    };
    // What other devices saved, and what was left over from last time.
    later(1500);
    const listener = addDatabaseChangeListener(({ tableName }) => {
      if (tableName === 'setting') return; // where this very file keeps its notes
      changes++;
      later(QUIET_MS);
      // Once: an import changes thousands of rows.
      if (marked) return;
      marked = true;
      write(db, DEVICE_KEYS.dirty, '1').catch((e: unknown) => {
        marked = false;
        console.warn('Noting a change for Drive failed', e);
      });
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const away = leftAt ? Date.now() - leftAt : 0;
        if (away > AWAY_MS && driveLinked()) void renewDrive().then(() => later(1500));
        return;
      }
      leftAt = Date.now();
      // The app may not come back: do not wait.
      if (timer !== undefined) {
        clearTimeout(timer);
        void go();
      }
    });
    return () => {
      clearTimeout(timer);
      listener.remove();
      app.remove();
    };
  }, [db]);
}
