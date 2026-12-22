import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

const timestamps = {
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
};

export const site = sqliteTable('site', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  lat: real('lat').notNull(),
  lon: real('lon').notNull(),
  radiusM: integer('radius_m').notNull().default(200),
  ...timestamps,
  deletedAt: text('deleted_at'),
});

export const observation = sqliteTable(
  'observation',
  {
    id: text('id').primaryKey(),
    /** Null for an imported name not yet mapped to a taxon. */
    taxonId: text('taxon_id'),
    taxonRaw: text('taxon_raw'),
    /** ISO 8601 with the local offset, e.g. 2026-05-01T08:12:00+02:00. */
    observedAt: text('observed_at').notNull(),
    lat: real('lat'),
    lon: real('lon'),
    accuracyM: real('accuracy_m'),
    siteId: text('site_id').references(() => site.id),
    continentId: text('continent_id'),
    countryId: text('country_id'),
    admin1Id: text('admin1_id'),
    admin2Id: text('admin2_id'),
    count: integer('count'),
    countPresent: integer('count_present', { mode: 'boolean' }).notNull().default(false),
    sex: text('sex'),
    age: text('age'),
    breedingCode: text('breeding_code'),
    behavior: text('behavior'),
    notes: text('notes'),
    certainty: text('certainty', { enum: ['certain', 'probable', 'possible'] })
      .notNull()
      .default('certain'),
    heardOnly: integer('heard_only', { mode: 'boolean' }).notNull().default(false),
    isEscape: integer('is_escape', { mode: 'boolean' }).notNull().default(false),
    origin: text('origin', { enum: ['app', 'ebird', 'faune_france', 'observation_org', 'other'] })
      .notNull()
      .default('app'),
    externalId: text('external_id'),
    importBatchId: text('import_batch_id'),
    ...timestamps,
    deletedAt: text('deleted_at'),
  },
  (t) => [
    index('observation_taxon').on(t.taxonId),
    index('observation_date').on(t.observedAt),
    index('observation_country').on(t.countryId),
    index('observation_external').on(t.origin, t.externalId),
  ],
);

export const photo = sqliteTable('photo', {
  id: text('id').primaryKey(),
  observationId: text('observation_id')
    .notNull()
    .references(() => observation.id),
  uri: text('uri').notNull(),
  width: integer('width'),
  height: integer('height'),
  createdAt: text('created_at').notNull(),
});

export const importBatch = sqliteTable('import_batch', {
  id: text('id').primaryKey(),
  origin: text('origin').notNull(),
  fileName: text('file_name').notNull(),
  importedAt: text('imported_at').notNull(),
  rows: integer('rows').notNull(),
  matched: integer('matched').notNull(),
  duplicates: integer('duplicates').notNull(),
  unmatched: integer('unmatched').notNull(),
});

export const nameMapping = sqliteTable(
  'name_mapping',
  {
    origin: text('origin').notNull(),
    rawName: text('raw_name').notNull(),
    taxonId: text('taxon_id').notNull(),
    /** Null for a choice made before this was kept. */
    updatedAt: text('updated_at'),
  },
  (t) => [primaryKey({ columns: [t.origin, t.rawName] })],
);

export const badgeAward = sqliteTable('badge_award', {
  badgeId: text('badge_id').primaryKey(),
  awardedAt: text('awarded_at').notNull(),
  observationId: text('observation_id'),
});

export const setting = sqliteTable('setting', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export type Observation = typeof observation.$inferSelect;
export type NewObservation = typeof observation.$inferInsert;
export type Site = typeof site.$inferSelect;

/** A target set by the user: N species in total, in a year, and/or in a region. */
export const goal = sqliteTable('goal', {
  id: text('id').primaryKey(),
  target: integer('target').notNull(),
  /** Calendar year, or null for all time. */
  year: integer('year'),
  /** Reference region id (continent, country, admin1 or admin2), or null for everywhere. */
  regionId: text('region_id'),
  ...timestamps,
  deletedAt: text('deleted_at'),
});
