import { isNull } from 'drizzle-orm';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { JournalDb } from '@/db/journal/client';
import { observation } from '@/db/journal/schema';
import { getRegions, getTaxa } from '@/db/reference/queries';
import type { ExportRow } from '@/domain/exchange/export';
import type { Lang } from '@/i18n';

/** Every active sighting with its names and places spelled out, oldest first. */
export async function exportRows(
  journal: JournalDb,
  reference: SQLiteDatabase,
  lang: Lang,
): Promise<ExportRow[]> {
  const rows = await journal
    .select()
    .from(observation)
    .where(isNull(observation.deletedAt))
    .orderBy(observation.observedAt);
  const taxa = await getTaxa(reference, [
    ...new Set(rows.flatMap((o) => (o.taxonId ? [o.taxonId] : []))),
  ]);
  const parents = await getTaxa(reference, [
    ...new Set([...taxa.values()].flatMap((t) => (t.parentId ? [t.parentId] : []))),
  ]);
  const regions = await getRegions(reference, [
    ...new Set(rows.flatMap((o) => [o.countryId, o.admin1Id].filter((id) => id != null))),
  ]);
  const regionName = (id: string | null) => {
    const r = id ? regions.get(id) : undefined;
    return r ? (lang === 'fr' ? r.nameFr : r.nameEn) : null;
  };
  return rows.map((o) => {
    const taxon = o.taxonId ? taxa.get(o.taxonId) : undefined;
    // Subspecies carry no common name of their own.
    const species = taxon?.parentId ? parents.get(taxon.parentId) : taxon;
    return {
      ...o,
      sci: taxon?.sci ?? o.taxonRaw,
      nameFr: species?.nameFr ?? null,
      nameEn: species?.nameEn ?? null,
      country: regionName(o.countryId),
      region: regionName(o.admin1Id),
    };
  });
}
