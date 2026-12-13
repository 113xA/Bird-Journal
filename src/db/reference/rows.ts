import type { Media, ProfileSection, Region, TaxonSummary, Trait } from './types';

/** Row shapes as stored by the pipeline (snake_case), mapped to app types. */
type Raw = Record<string, unknown>;
const str = (v: unknown): string | null => (v == null ? null : String(v));
const num = (v: unknown): number | null => (v == null ? null : Number(v));

export const TAXON_COLUMNS =
  'id, rank, parent_id, sci, name_fr, name_en, order_sci, family_sci, family_en, iucn, wp_status';

export const toTaxon = (r: Raw): TaxonSummary => ({
  id: String(r.id),
  rank: r.rank === 'subspecies' ? 'subspecies' : 'species',
  parentId: str(r.parent_id),
  sci: String(r.sci),
  nameFr: str(r.name_fr),
  nameEn: str(r.name_en),
  orderSci: str(r.order_sci),
  familySci: str(r.family_sci),
  familyEn: str(r.family_en),
  iucn: str(r.iucn),
  wpStatus: r.wp_status === 'regular' || r.wp_status === 'accidental' ? r.wp_status : null,
});

export const toRegion = (r: Raw): Region => ({
  id: String(r.id),
  level: String(r.level) as Region['level'],
  parentId: str(r.parent_id),
  nameFr: String(r.name_fr),
  nameEn: String(r.name_en),
  bbox: r.bbox ? (JSON.parse(String(r.bbox)) as Region['bbox']) : null,
});

export const toSection = (r: Raw): ProfileSection => ({
  section: String(r.section),
  lang: String(r.lang),
  text: String(r.text),
  sourceId: String(r.source_id),
  sourceUrl: str(r.source_url),
});

export const toTrait = (r: Raw): Trait => ({
  key: String(r.key),
  min: num(r.min),
  max: num(r.max),
  unit: str(r.unit),
  valueText: str(r.value_text),
  sourceId: String(r.source_id),
});

export const toMedia = (r: Raw): Media => ({
  id: String(r.id),
  kind: r.kind === 'audio' ? 'audio' : 'image',
  role: String(r.role),
  url: String(r.url),
  author: str(r.author),
  license: String(r.license),
  licenseUrl: str(r.license_url),
  sourceUrl: String(r.source_url),
  isAi: Number(r.is_ai) === 1,
  isNc: Number(r.is_nc) === 1,
  extra: r.extra ? (JSON.parse(String(r.extra)) as Record<string, unknown>) : {},
});
