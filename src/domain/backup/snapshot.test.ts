import { unzipSync } from 'fflate';

import { packArchive, unpackArchive } from './archive';
import {
  BACKUP_VERSION,
  backupFileName,
  emptyTables,
  isEmptyPlan,
  makeSnapshot,
  parseSnapshot,
  planMerge,
} from './snapshot';

const obs = (id: string, updatedAt: string, extra: Record<string, unknown> = {}) => ({
  id,
  observedAt: '2026-05-01T08:00:00+02:00',
  taxonId: 't1',
  updatedAt,
  createdAt: '2026-05-01T06:00:00.000Z',
  ...extra,
});

describe('parseSnapshot', () => {
  it('round-trips a snapshot', () => {
    const tables = { ...emptyTables(), observation: [obs('a', '2026-05-01T06:00:00.000Z')] };
    const s = makeSnapshot(tables, '2026-12-16T10:00:00.000Z');
    const r = parseSnapshot(JSON.parse(JSON.stringify(s)));
    expect(r).toEqual({ ok: true, snapshot: s });
  });

  it('rejects other files, newer versions and bad rows', () => {
    expect(parseSnapshot({ hello: 1 })).toEqual({ ok: false, error: 'format' });
    const s = makeSnapshot(emptyTables(), 'x');
    expect(parseSnapshot({ ...s, version: BACKUP_VERSION + 1 })).toEqual({
      ok: false,
      error: 'version',
    });
    expect(parseSnapshot({ ...s, tables: { observation: [{ id: 1 }] } })).toEqual({
      ok: false,
      error: 'shape',
    });
  });

  it('fills tables missing from older backups', () => {
    const r = parseSnapshot({ ...makeSnapshot(emptyTables(), 'x'), tables: {} });
    expect(r.ok && r.snapshot.tables.setting).toEqual([]);
  });
});

describe('planMerge', () => {
  it('adds missing rows and keeps local ones', () => {
    const local = { ...emptyTables(), observation: [obs('a', '2026-01-01T00:00:00.000Z')] };
    const incoming = { ...emptyTables(), observation: [obs('b', '2026-01-01T00:00:00.000Z')] };
    const p = planMerge(local, incoming);
    expect(p.insert.observation.map((r) => r.id)).toEqual(['b']);
    expect(p.sightings).toEqual({ added: 1, updated: 0 });
  });

  it('newer updatedAt wins, including soft deletes', () => {
    const local = { ...emptyTables(), observation: [obs('a', '2026-01-01T00:00:00.000Z')] };
    const deleted = obs('a', '2026-02-01T00:00:00.000Z', { deletedAt: '2026-02-01T00:00:00.000Z' });
    expect(
      planMerge(local, { ...emptyTables(), observation: [deleted] }).update.observation,
    ).toEqual([deleted]);
    const older = obs('a', '2025-01-01T00:00:00.000Z', { notes: 'old' });
    expect(isEmptyPlan(planMerge(local, { ...emptyTables(), observation: [older] }))).toBe(true);
  });

  it('keeps local settings and name mappings on conflict', () => {
    const local = {
      ...emptyTables(),
      setting: [{ key: 'lang', value: 'fr' }],
      nameMapping: [{ origin: 'ebird', rawName: 'Robin', taxonId: 't1' }],
    };
    const incoming = {
      ...emptyTables(),
      setting: [{ key: 'lang', value: 'en' }],
      nameMapping: [
        { origin: 'ebird', rawName: 'Robin', taxonId: 't2' },
        { origin: 'ebird', rawName: 'Wren', taxonId: 't3' },
      ],
    };
    const p = planMerge(local, incoming);
    expect(p.insert.setting).toEqual([]);
    expect(p.insert.nameMapping.map((r) => r.rawName)).toEqual(['Wren']);
  });

  it('takes the newest choice for an imported name, and any dated one over an old one', () => {
    const table = (taxonId: string, updatedAt: string | null) => ({
      ...emptyTables(),
      nameMapping: [{ origin: 'ebird', rawName: 'Wryneck', taxonId, updatedAt }],
    });
    const old = table('a', null);
    const first = table('b', '2026-12-22T10:00:00.000Z');
    const second = table('c', '2026-12-22T11:00:00.000Z');
    expect(planMerge(first, second).update.nameMapping).toEqual(second.nameMapping);
    expect(planMerge(old, first).update.nameMapping).toEqual(first.nameMapping);
    expect(isEmptyPlan(planMerge(second, first))).toBe(true);
    expect(isEmptyPlan(planMerge(first, old))).toBe(true);
  });

  it('does not insert duplicates present twice in the backup', () => {
    const r = obs('a', '2026-01-01T00:00:00.000Z');
    const p = planMerge(emptyTables(), { ...emptyTables(), observation: [r, r] });
    expect(p.insert.observation).toHaveLength(1);
  });
});

describe('archive', () => {
  it('packs and unpacks a ZIP', () => {
    const s = makeSnapshot(
      {
        ...emptyTables(),
        observation: [obs('a', '2026-01-01T00:00:00.000Z', { notes: 'Mésange' })],
      },
      '2026-12-16T10:00:00.000Z',
    );
    expect(unpackArchive(packArchive(s))).toEqual({ ok: true, snapshot: s });
  });

  it('keeps photos as files in the ZIP and drops the ones without a file', () => {
    const photo = (id: string, uri: string) => ({
      id,
      uri,
      observationId: 'a',
      width: 2,
      height: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const kept = [
      photo('p1', `data:image/jpeg;base64,${btoa('\xff\xd8\x00pic')}`),
      photo('p2', ''),
    ];
    const s = makeSnapshot(
      { ...emptyTables(), photo: [...kept, photo('p3', 'photos/p3.jpg')] },
      '2026-12-16T10:00:00.000Z',
    );
    const zip = packArchive(s);
    expect(Object.keys(unzipSync(zip)).sort()).toEqual(['journal.json', 'photos/p1.jpg']);
    const back = unpackArchive(zip);
    expect(back.ok && back.snapshot.tables.photo).toEqual(kept);
  });

  it('accepts bare JSON and rejects garbage', () => {
    const s = makeSnapshot(emptyTables(), 'x');
    expect(unpackArchive(new TextEncoder().encode(JSON.stringify(s))).ok).toBe(true);
    expect(unpackArchive(new Uint8Array([0x50, 0x4b, 1, 2]))).toEqual({
      ok: false,
      error: 'format',
    });
    expect(unpackArchive(new TextEncoder().encode('not json'))).toEqual({
      ok: false,
      error: 'format',
    });
  });

  it('names the file by date', () => {
    expect(backupFileName('2026-12-16T10:00:00.000Z')).toBe('bird-journal-2026-12-16.zip');
  });
});

describe('every table', () => {
  const T = '2026-12-22T10:00:00.000Z';
  const times = { createdAt: T, updatedAt: T, deletedAt: null };
  const full = {
    site: [{ id: 's', name: 'Lac', lat: 50.1, lon: 4.2, radiusM: 200, ...times }],
    observation: [obs('o', T, { siteId: 's' })],
    photo: [{ id: 'p', observationId: 'o', uri: '', width: 2, height: 1, createdAt: T }],
    importBatch: [
      {
        id: 'b',
        origin: 'ebird',
        fileName: 'a.csv',
        importedAt: T,
        rows: 1,
        matched: 1,
        duplicates: 0,
        unmatched: 0,
      },
    ],
    nameMapping: [{ origin: 'ebird', rawName: 'Merle', taxonId: 't1' }],
    badgeAward: [{ badgeId: 'first', awardedAt: T, observationId: null }],
    goal: [{ id: 'g', target: 100, year: 2026, regionId: null, ...times }],
    setting: [{ key: 'birds.country', value: 'BE' }],
  };

  it('can be read back from a backup', () => {
    const r = unpackArchive(packArchive(makeSnapshot(full, T)));
    expect(r.ok && r.snapshot.tables).toEqual(full);
  });

  it('passes on a deleted goal and a removed photo, and never brings them back', () => {
    const later = '2026-12-23T10:00:00.000Z';
    const before = { ...full, photo: [{ ...full.photo[0], uri: 'data:image/jpeg;base64,AA==' }] };
    const after = { ...full, goal: [{ ...full.goal[0], updatedAt: later, deletedAt: later }] };
    const plan = planMerge(before, after);
    expect(plan.update.goal).toEqual(after.goal);
    expect(plan.update.photo).toEqual(after.photo);
    expect(isEmptyPlan(planMerge(after, before))).toBe(true);
  });
});
