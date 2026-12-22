import { packArchive, unpackArchive } from '@/domain/backup/archive';
import { emptyTables, makeSnapshot, type Row, type Tables } from '@/domain/backup/snapshot';

import { type Remote, type Store, syncWithDrive, UnreadableBackup } from './sync';

const T = '2026-12-22T10:00:00.000Z';
const obs = (id: string, updatedAt = T): Row => ({ id, observedAt: T, updatedAt, deletedAt: null });
const tables = (...observation: Row[]): Tables => ({ ...emptyTables(), observation });

function journal(t: Tables): Store & { ids(): unknown[] } {
  return {
    read: async () => t,
    merge: (p) => {
      const changed = new Map(p.update.observation.map((r) => [r.id, r]));
      t = tables(...t.observation.map((r) => changed.get(r.id) ?? r), ...p.insert.observation);
    },
    ids: () => t.observation.map((r) => r.id).sort(),
  };
}

function drive(start: Uint8Array | null) {
  let bytes = start;
  let rev = 1;
  const file = () => ({ id: 'f', modifiedTime: `r${rev}` });
  const remote: Remote = {
    find: async () => (bytes ? file() : null),
    download: jest.fn(async () => bytes ?? new Uint8Array()),
    upload: jest.fn(async (b: Uint8Array) => {
      bytes = b;
      rev++;
      return file();
    }),
  };
  const ids = () => {
    const r = unpackArchive(bytes ?? new Uint8Array());
    return r.ok ? r.snapshot.tables.observation.map((o) => o.id).sort() : null;
  };
  return { remote, ids };
}
const zip = (t: Tables) => packArchive(makeSnapshot(t, T));

describe('syncWithDrive', () => {
  it('creates the copy the first time', async () => {
    const d = drive(null);
    const r = await syncWithDrive(journal(tables(obs('a'))), d.remote, {
      seen: null,
      dirty: false,
      now: T,
    });
    expect(r).toEqual({ file: { id: 'f', modifiedTime: 'r2' }, uploaded: true, arrived: 0 });
    expect(d.ids()).toEqual(['a']);
  });

  it('keeps the birds another device saved, on both sides', async () => {
    const d = drive(zip(tables(obs('ipad'))));
    const j = journal(tables(obs('desktop')));
    await syncWithDrive(j, d.remote, { seen: 'r0', dirty: true, now: T });
    expect(j.ids()).toEqual(['desktop', 'ipad']);
    expect(d.ids()).toEqual(['desktop', 'ipad']);
  });

  it('never replaces a full copy with an empty journal', async () => {
    const d = drive(zip(tables(obs('a'), obs('b'))));
    const j = journal(tables());
    const r = await syncWithDrive(j, d.remote, { seen: null, dirty: true, now: T });
    expect(r).toMatchObject({ uploaded: false, arrived: 2 });
    expect(j.ids()).toEqual(['a', 'b']);
    expect(d.ids()).toEqual(['a', 'b']);
  });

  it('does not download its own copy again', async () => {
    const d = drive(zip(tables(obs('a'))));
    await syncWithDrive(journal(tables(obs('a'), obs('b'))), d.remote, {
      seen: 'r1',
      dirty: true,
      now: T,
    });
    expect(d.remote.download).not.toHaveBeenCalled();
    expect(d.ids()).toEqual(['a', 'b']);
  });

  it('uploads nothing when nothing changed', async () => {
    const d = drive(zip(tables(obs('a'))));
    const j = journal(tables(obs('a')));
    for (const seen of ['r1', null])
      expect((await syncWithDrive(j, d.remote, { seen, dirty: false, now: T })).uploaded).toBe(
        false,
      );
    expect(d.remote.upload).not.toHaveBeenCalled();
  });

  it('leaves a copy it cannot read alone', async () => {
    const d = drive(new Uint8Array([1, 2, 3]));
    await expect(
      syncWithDrive(journal(tables(obs('a'))), d.remote, { seen: null, dirty: true, now: T }),
    ).rejects.toBeInstanceOf(UnreadableBackup);
    expect(d.remote.upload).not.toHaveBeenCalled();
  });

  it('starts over when another device saved meanwhile', async () => {
    const d = drive(zip(tables(obs('a'))));
    const ipad = journal(tables(obs('a'), obs('ipad')));
    const desktop = journal(tables(obs('a'), obs('desktop')));
    const slow: typeof desktop = {
      ...desktop,
      read: async () => {
        const mine = await desktop.read();
        // The iPad saves while the desktop is packing.
        if (!d.ids()?.includes('ipad'))
          await syncWithDrive(ipad, d.remote, { seen: 'r1', dirty: true, now: T });
        return mine;
      },
    };
    await syncWithDrive(slow, d.remote, { seen: 'r1', dirty: true, now: T });
    expect(d.ids()).toEqual(['a', 'desktop', 'ipad']);
  });
});
