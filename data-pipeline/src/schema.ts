// reference.db schema. Documented in docs/ARCHITECTURE.md.
export const REFERENCE_SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS source (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL,
  license TEXT NOT NULL, attribution TEXT NOT NULL, retrieved_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS taxon (
  id TEXT PRIMARY KEY, rank TEXT NOT NULL, parent_id TEXT,
  sci TEXT NOT NULL, name_fr TEXT, name_en TEXT,
  order_sci TEXT, family_sci TEXT, family_fr TEXT, family_en TEXT,
  sort_order INTEGER NOT NULL, iucn TEXT, wp_status TEXT, profile_level TEXT,
  home_id TEXT, home_rarity INTEGER
);
CREATE INDEX IF NOT EXISTS taxon_sci ON taxon (sci);
CREATE TABLE IF NOT EXISTS taxon_alias (
  taxon_id TEXT NOT NULL, scheme TEXT NOT NULL, value TEXT NOT NULL,
  PRIMARY KEY (scheme, value, taxon_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS search_term (
  taxon_id TEXT NOT NULL, lang TEXT NOT NULL, term_norm TEXT NOT NULL, weight REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS search_term_norm ON search_term (term_norm);
CREATE TABLE IF NOT EXISTS trait (
  taxon_id TEXT NOT NULL, key TEXT NOT NULL, min REAL, max REAL, unit TEXT, value_text TEXT,
  source_id TEXT NOT NULL, PRIMARY KEY (taxon_id, key)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS profile_section (
  taxon_id TEXT NOT NULL, section TEXT NOT NULL, lang TEXT NOT NULL, text TEXT NOT NULL,
  source_id TEXT NOT NULL, source_url TEXT, PRIMARY KEY (taxon_id, section, lang)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY, taxon_id TEXT NOT NULL, kind TEXT NOT NULL, role TEXT NOT NULL,
  url TEXT NOT NULL, thumb_asset TEXT, author TEXT, license TEXT NOT NULL, license_url TEXT,
  source_url TEXT NOT NULL, is_ai INTEGER NOT NULL DEFAULT 0, is_nc INTEGER NOT NULL DEFAULT 0,
  extra TEXT
);
CREATE INDEX IF NOT EXISTS media_taxon ON media (taxon_id, kind, role);
CREATE TABLE IF NOT EXISTS thumb (taxon_id TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS region (
  id TEXT PRIMARY KEY, level TEXT NOT NULL, parent_id TEXT,
  name_fr TEXT NOT NULL, name_en TEXT NOT NULL, bbox TEXT
);
CREATE TABLE IF NOT EXISTS region_geom (region_id TEXT PRIMARY KEY, geojson TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS region_species (
  region_id TEXT NOT NULL, taxon_id TEXT NOT NULL, status TEXT, scarcity REAL,
  source_id TEXT NOT NULL, rarity INTEGER, home_id TEXT, home_km INTEGER,
  PRIMARY KEY (region_id, taxon_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS region_distance (
  from_id TEXT NOT NULL, to_id TEXT NOT NULL, km INTEGER NOT NULL, PRIMARY KEY (from_id, to_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS presence_month (
  taxon_id TEXT NOT NULL, region_id TEXT NOT NULL,
  -- percent of the peak month, 0-100
  m01 INTEGER, m02 INTEGER, m03 INTEGER, m04 INTEGER, m05 INTEGER, m06 INTEGER,
  m07 INTEGER, m08 INTEGER, m09 INTEGER, m10 INTEGER, m11 INTEGER, m12 INTEGER,
  PRIMARY KEY (taxon_id, region_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS range_cell (
  taxon_id TEXT NOT NULL, cell TEXT NOT NULL, weight REAL NOT NULL,
  PRIMARY KEY (taxon_id, cell)
) WITHOUT ROWID;
`;

/** Columns added after the first build: an existing reference.db gets them on opening. */
export const ADDED_COLUMNS: [table: string, column: string, type: string][] = [
  ['taxon', 'home_id', 'TEXT'],
  ['taxon', 'home_rarity', 'INTEGER'],
  ['region_species', 'rarity', 'INTEGER'],
  ['region_species', 'home_id', 'TEXT'],
  ['region_species', 'home_km', 'INTEGER'],
];
