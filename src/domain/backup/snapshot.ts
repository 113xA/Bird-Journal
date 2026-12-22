/**
 * Journal backup format: every journal table as plain rows, versioned.
 * Pure: no I/O, so the same code serves the ZIP export and the cloud backup.
 */

export const BACKUP_FORMAT = 'bird-journal-backup';
export const BACKUP_VERSION = 1;

/** Insert order: parents before children (site before observation before photo). */
export const TABLES = [
  'site',
  'observation',
  'photo',
  'importBatch',
  'nameMapping',
  'badgeAward',
  'goal',
  'setting',
] as const;

export type TableName = (typeof TABLES)[number];
export type Row = Record<string, unknown>;
export type Tables = Record<TableName, Row[]>;

export interface Snapshot {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  tables: Tables;
}

export type ParseError = 'format' | 'version' | 'shape';
export type ParseResult = { ok: true; snapshot: Snapshot } | { ok: false; error: ParseError };

export function emptyTables(): Tables {
  return {
    site: [],
    observation: [],
    photo: [],
    importBatch: [],
    nameMapping: [],
    badgeAward: [],
    goal: [],
    setting: [],
  };
}

export function makeSnapshot(tables: Tables, exportedAt: string): Snapshot {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt, tables };
}

/** Identity of a row, per table. */
export function rowKey(table: TableName, r: Row): string {
  switch (table) {
    case 'nameMapping':
      return `${String(r.origin)}\u0000${String(r.rawName)}`;
    case 'badgeAward':
      return String(r.badgeId);
    case 'setting':
      return String(r.key);
    default:
      return String(r.id);
  }
}

const KEY_FIELDS: Record<TableName, string[]> = {
  site: ['id'],
  observation: ['id', 'observedAt'],
  photo: ['id', 'observationId'],
  importBatch: ['id'],
  nameMapping: ['origin', 'rawName', 'taxonId'],
  badgeAward: ['badgeId'],
  goal: ['id'],
  setting: ['key'],
};

function isRow(v: unknown): v is Row {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Validates untrusted JSON. Tables missing from an older backup become empty. */
export function parseSnapshot(raw: unknown): ParseResult {
  if (!isRow(raw) || raw.format !== BACKUP_FORMAT) return { ok: false, error: 'format' };
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) {
    return { ok: false, error: 'version' };
  }
  if (typeof raw.exportedAt !== 'string' || !isRow(raw.tables))
    return { ok: false, error: 'shape' };
  const tables = emptyTables();
  for (const name of TABLES) {
    const rows = raw.tables[name];
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) return { ok: false, error: 'shape' };
    for (const r of rows) {
      if (!isRow(r) || KEY_FIELDS[name].some((f) => typeof r[f] !== 'string')) {
        return { ok: false, error: 'shape' };
      }
    }
    tables[name] = rows as Row[];
  }
  return {
    ok: true,
    snapshot: makeSnapshot(tables, raw.exportedAt),
  };
}

export interface MergePlan {
  insert: Tables;
  update: Tables;
  /** Sightings only, for the confirmation message; deleted rows are not counted as added. */
  sightings: { added: number; updated: number };
}

const VERSIONED: ReadonlySet<TableName> = new Set(['site', 'observation', 'goal', 'nameMapping']);
/** A name chosen before its time was kept has none: any later choice is newer. */
const stamp = (r: Row): string => (typeof r.updatedAt === 'string' ? r.updatedAt : '');

/**
 * Merges a backup into the local journal without losing anything local:
 * rows missing locally are added; for sites, sightings, goals and matched names the newer
 * `updatedAt` wins (soft deletes travel the same way); a photo removed on
 * either side stays removed; other tables keep the local row on conflict.
 */
export function planMerge(local: Tables, incoming: Tables): MergePlan {
  const insert = emptyTables();
  const update = emptyTables();
  for (const name of TABLES) {
    const mine = new Map(local[name].map((r) => [rowKey(name, r), r]));
    for (const r of incoming[name]) {
      const existing = mine.get(rowKey(name, r));
      if (!existing) {
        insert[name].push(r);
        mine.set(rowKey(name, r), r);
      } else if (
        (name === 'photo' && r.uri === '' && existing.uri !== '') ||
        (VERSIONED.has(name) && stamp(r) > stamp(existing))
      ) {
        update[name].push(r);
      }
    }
  }
  return {
    insert,
    update,
    sightings: {
      added: insert.observation.filter((r) => r.deletedAt == null).length,
      updated: update.observation.length,
    },
  };
}

export function isEmptyPlan(p: MergePlan): boolean {
  return TABLES.every((t) => p.insert[t].length === 0 && p.update[t].length === 0);
}

/** e.g. bird-journal-2026-12-16.zip */
export function backupFileName(exportedAt: string): string {
  return `bird-journal-${exportedAt.slice(0, 10)}.zip`;
}
