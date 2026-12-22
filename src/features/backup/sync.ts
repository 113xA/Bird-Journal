import { packArchive, unpackArchive } from '@/domain/backup/archive';
import {
  isEmptyPlan,
  makeSnapshot,
  type MergePlan,
  type ParseError,
  planMerge,
  type Tables,
} from '@/domain/backup/snapshot';

import type { DriveFile } from './drive';

/** The journal, as far as the backup needs it. */
export interface Store {
  read(): Promise<Tables>;
  merge(plan: MergePlan): void;
}

/** The user's Drive, signed in. */
export interface Remote {
  find(): Promise<DriveFile | null>;
  download(id: string): Promise<Uint8Array>;
  upload(bytes: Uint8Array, existingId: string | null): Promise<DriveFile>;
}

/** The backup on Drive cannot be read by this version. It is left as it is. */
export class UnreadableBackup extends Error {
  constructor(readonly reason: ParseError) {
    super(`Unreadable backup: ${reason}`);
    this.name = 'UnreadableBackup';
  }
}

/**
 * Brings the journal and its copy on Drive together. Another device may have saved there since:
 * its sightings are added here first, so that no device ever overwrites those of another.
 *
 * `seen`: when the copy we last read or wrote was changed. `dirty`: there are changes here that are
 * not on Drive. Returns the copy that is there now, whether it was written, and how many sightings
 * came in from it.
 */
export async function syncWithDrive(
  store: Store,
  remote: Remote,
  { seen, dirty, now }: { seen: string | null; dirty: boolean; now: string },
): Promise<{ file: DriveFile; uploaded: boolean; arrived: number }> {
  const file = await remote.find();
  // A device that joins has everything to compare with below: its changes show there.
  let upload = dirty && !(file && seen == null);
  let arrived = 0;
  if (file && file.modifiedTime !== seen) {
    const theirs = unpackArchive(await remote.download(file.id));
    if (!theirs.ok) throw new UnreadableBackup(theirs.error);
    const plan = planMerge(await store.read(), theirs.snapshot.tables);
    if (!isEmptyPlan(plan)) store.merge(plan);
    arrived = plan.sightings.added + plan.sightings.updated;
    upload ||= !isEmptyPlan(planMerge(theirs.snapshot.tables, await store.read()));
  }
  if (file && !upload) return { file, uploaded: false, arrived };
  const bytes = packArchive(makeSnapshot(await store.read(), now));
  // Another device may have saved while this one was busy: then its birds come first.
  // shortcut: a save within the same second still wins, use one file per device if that ever matters
  if ((await remote.find())?.modifiedTime !== file?.modifiedTime) {
    const next = { seen: file?.modifiedTime ?? null, dirty: true, now };
    const again = await syncWithDrive(store, remote, next);
    return { ...again, arrived: arrived + again.arrived };
  }
  return { file: await remote.upload(bytes, file?.id ?? null), uploaded: true, arrived };
}
