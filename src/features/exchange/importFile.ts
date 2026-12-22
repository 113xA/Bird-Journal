import { randomUUID } from 'expo-crypto';
import { and, eq, isNull } from 'drizzle-orm';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { JournalDb } from '@/db/journal/client';
import {
  importBatch,
  nameMapping,
  type NewObservation,
  observation,
  site,
} from '@/db/journal/schema';
import { editedAt } from '@/db/journal/stamp';
import { createLocator } from '@/db/reference/locate';
import { getTaxa, searchTaxa, speciesWithEpithet, taxaNamed } from '@/db/reference/queries';
import type { TaxonSummary } from '@/db/reference/types';
import { decodeText, parseDelimited } from '@/domain/exchange/csv';
import {
  type Columns,
  type ImportOrigin,
  isUsable,
  readTable,
  type Table,
} from '@/domain/exchange/formats';
import { matchNames, termsOf } from '@/domain/exchange/match';
import { type ParsedFile, parseTable } from '@/domain/exchange/parse';
import { type ImportPlan, planImport, type UnmatchedName } from '@/domain/exchange/plan';
import { distanceM } from '@/domain/geo/geo';
import { normalizeName } from '@/domain/search/normalize';
import { activeObservations, localIso } from '@/features/journal/repo';

export class ImportError extends Error {
  constructor(readonly reason: 'spreadsheet' | 'empty') {
    super(reason);
  }
}

/** Rows per INSERT: 32 columns each, under SQLite's bound-parameter limit. */
const CHUNK = 200;

export function openTable(bytes: Uint8Array): Table {
  // .xlsx is a ZIP ("PK"), .xls an OLE document.
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
    throw new ImportError('spreadsheet');
  }
  const table = readTable(parseDelimited(decodeText(bytes)));
  if (!table) throw new ImportError('empty');
  return table;
}

export interface Review {
  file: ParsedFile;
  plan: ImportPlan;
}

/** Reads the rows, matches their names and compares them with the journal. */
export async function reviewImport(
  journal: JournalDb,
  reference: SQLiteDatabase,
  table: Table,
  columns: Columns = table.columns,
): Promise<Review> {
  const file = parseTable(table, columns);
  const mapped = await journal
    .select()
    .from(nameMapping)
    .where(eq(nameMapping.origin, table.origin));
  const taxonOf = matchNames(
    file.rows,
    await taxaNamed(reference, termsOf(file.rows)),
    new Map(mapped.map((m) => [m.rawName, m.taxonId])),
  );
  const existing = await activeObservations(journal);
  const ids = new Set([
    ...taxonOf.values(),
    ...existing.flatMap((o) => (o.taxonId ? [o.taxonId] : [])),
  ]);
  const taxa = await getTaxa(reference, [...ids]);
  const speciesOf = (id: string) => {
    const taxon = taxa.get(id);
    return taxon?.rank === 'subspecies' ? (taxon.parentId ?? id) : id;
  };
  const plan = planImport(
    file.rows,
    table.origin,
    taxonOf,
    speciesOf,
    existing.map((o) => ({ ...o, speciesId: o.taxonId && speciesOf(o.taxonId) })),
  );
  return { file, plan };
}

export { isUsable };

/** Likely species for a name the reference does not know. */
export async function suggestFor(
  reference: SQLiteDatabase,
  unmatched: UnmatchedName,
): Promise<TaxonSummary[]> {
  const epithet = unmatched.sci?.split(' ')[1];
  const byEpithet =
    epithet && epithet.length > 4 ? await speciesWithEpithet(reference, epithet) : [];
  if (byEpithet.length > 0 || !unmatched.name) return byEpithet;
  return searchTaxa(reference, unmatched.name, 3);
}

/** Remembers the user's choice, so the name matches now and in every later file. */
export async function saveMapping(
  journal: JournalDb,
  origin: ImportOrigin,
  rawName: string,
  taxonId: string,
): Promise<void> {
  await journal
    .insert(nameMapping)
    .values({ origin, rawName, taxonId, updatedAt: new Date().toISOString() })
    .onConflictDoUpdate({
      target: [nameMapping.origin, nameMapping.rawName],
      set: { taxonId, updatedAt: editedAt(nameMapping.updatedAt) },
    });
}

/**
 * Corrects a choice, also in the sightings imported under that name. One the user has given another
 * species since keeps it.
 */
export function changeMapping(
  journal: JournalDb,
  { origin, rawName, taxonId: before }: typeof nameMapping.$inferSelect,
  taxonId: string,
): void {
  journal.transaction((tx) => {
    tx.update(nameMapping)
      .set({ taxonId, updatedAt: editedAt(nameMapping.updatedAt) })
      .where(and(eq(nameMapping.origin, origin), eq(nameMapping.rawName, rawName)))
      .run();
    tx.update(observation)
      .set({ taxonId, updatedAt: editedAt(observation.updatedAt) })
      .where(
        and(
          eq(observation.origin, origin as ImportOrigin),
          eq(observation.taxonRaw, rawName),
          eq(observation.taxonId, before),
          isNull(observation.deletedAt),
        ),
      )
      .run();
  });
}

/**
 * The file gives wall-clock time only. It keeps that time, with this device's offset on that day;
 * the app never converts it, so the day and hour stay as written.
 */
const withOffset = (wall: string) => (wall.length > 10 ? localIso(new Date(wall)) : wall);

const SITE_RADIUS_M = 200;

/** Stores the sightings, all or none, and returns how many went in. */
export async function runImport(
  journal: JournalDb,
  reference: SQLiteDatabase,
  { file, plan }: Review,
  fileName: string,
  withDuplicates: boolean,
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const rows = withDuplicates ? [...plan.fresh, ...plan.duplicates] : plan.fresh;
  const now = new Date().toISOString();
  const batchId = randomUUID();
  const locate = createLocator(reference);
  const located = new Map<string, Awaited<ReturnType<typeof locate>>>();
  const sites = (await journal.select().from(site)).filter((s) => !s.deletedAt);
  const newSites: (typeof site.$inferInsert)[] = [];
  const siteFor = (name: string, lat: number, lon: number) => {
    const known = [...sites, ...newSites].find(
      (s) =>
        normalizeName(s.name) === normalizeName(name) &&
        distanceM({ lat: s.lat, lon: s.lon }, { lat, lon }) <= SITE_RADIUS_M,
    );
    if (known) return known.id;
    const id = randomUUID();
    newSites.push({ id, name, lat, lon, createdAt: now, updatedAt: now });
    return id;
  };

  const values: NewObservation[] = [];
  for (const [i, r] of rows.entries()) {
    let levels = null;
    let siteId: string | null = null;
    if (r.lat != null && r.lon != null) {
      const key = `${r.lat},${r.lon}`;
      levels = located.get(key) ?? (await locate(r.lat, r.lon));
      located.set(key, levels);
      if (r.place) siteId = siteFor(r.place, r.lat, r.lon);
    }
    values.push({
      id: randomUUID(),
      taxonId: r.taxonId,
      taxonRaw: r.sci ?? r.name,
      observedAt: withOffset(r.observedAt),
      lat: r.lat,
      lon: r.lon,
      siteId,
      ...levels,
      count: r.count,
      countPresent: r.countPresent,
      sex: r.sex,
      age: r.age,
      breedingCode: r.breedingCode,
      behavior: r.behavior,
      notes: r.notes,
      certainty: r.certainty,
      isEscape: r.isEscape,
      heardOnly: r.heardOnly,
      origin: file.origin,
      externalId: r.externalId,
      importBatchId: batchId,
      createdAt: now,
      updatedAt: now,
    });
    if (i % 25 === 0) onProgress?.(i, rows.length);
  }

  journal.transaction((tx) => {
    for (let i = 0; i < newSites.length; i += CHUNK) {
      tx.insert(site)
        .values(newSites.slice(i, i + CHUNK))
        .run();
    }
    for (let i = 0; i < values.length; i += CHUNK) {
      tx.insert(observation)
        .values(values.slice(i, i + CHUNK))
        .run();
    }
    tx.insert(importBatch)
      .values({
        id: batchId,
        origin: file.origin,
        fileName,
        importedAt: now,
        rows: file.rows.length + file.skipped.length,
        matched: values.length,
        duplicates: plan.duplicates.length,
        unmatched: plan.unmatched.reduce((n, u) => n + u.rows, 0),
      })
      .run();
  });
  return values.length;
}

/** Removes the sightings an import added. The file can be imported again afterwards. */
export async function undoImport(journal: JournalDb, batchId: string): Promise<void> {
  const now = new Date().toISOString();
  await journal
    .update(observation)
    .set({ deletedAt: now, updatedAt: editedAt(observation.updatedAt, now) })
    .where(and(eq(observation.importBatchId, batchId), isNull(observation.deletedAt)));
}
