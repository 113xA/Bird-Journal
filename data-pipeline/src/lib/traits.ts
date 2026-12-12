import type { Cell } from './ioc.ts';

export interface Trait {
  key: string;
  value?: number;
  text?: string;
  unit?: string;
}

/** Minimal CSV parser (RFC 4180 quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') ((field += '"'), i++);
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') (row.push(field), (field = ''));
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((f) => f !== '')) rows.push(row);
      ((row = []), (field = ''));
    } else field += ch;
  }
  row.push(field);
  if (row.some((f) => f !== '')) rows.push(row);
  return rows;
}

const AMNIOTE_FIELDS: [column: string, key: string, unit: string][] = [
  ['litter_or_clutch_size_n', 'clutch', 'eggs'],
  ['litters_or_clutches_per_y', 'broods_per_year', 'broods'],
  ['incubation_d', 'incubation_d', 'days'],
  ['fledging_age_d', 'fledging_d', 'days'],
  ['adult_body_mass_g', 'mass_g', 'g'],
  ['maximum_longevity_y', 'longevity_y', 'years'],
];

/** Amniote life-history database (Myhrvold et al. 2015). -999 means missing. Keyed by "Genus species". */
export function parseAmniote(rows: string[][]): Map<string, Trait[]> {
  const header = rows[0] ?? [];
  const idx = (c: string) => header.indexOf(c);
  const [cls, genus, species] = [idx('class'), idx('genus'), idx('species')];
  const result = new Map<string, Trait[]>();
  for (const r of rows.slice(1)) {
    if (r[cls] !== 'Aves') continue;
    const traits: Trait[] = [];
    for (const [column, key, unit] of AMNIOTE_FIELDS) {
      const value = Number(r[idx(column)]);
      if (Number.isFinite(value) && value !== -999 && value > 0) traits.push({ key, value, unit });
    }
    if (traits.length > 0) result.set(`${r[genus]} ${r[species]}`, traits);
  }
  return result;
}

const MIGRATION: Record<string, string> = { '1': 'sedentary', '2': 'partial', '3': 'migratory' };

/** AVONET (Tobias et al. 2022), one taxonomy sheet. Keyed by scientific name. */
export function parseAvonet(rows: Cell[][]): Map<string, Trait[]> {
  const header = (rows[0] ?? []).map((c) => String(c ?? ''));
  const idx = (c: string) => header.indexOf(c);
  const sciCol = header.findIndex((h) => /^Species\d$/.test(h));
  const str = (r: Cell[], c: string) => {
    const v = r[idx(c)];
    return v == null || v === 'NA' || v === '' ? undefined : String(v);
  };
  const result = new Map<string, Trait[]>();
  for (const r of rows.slice(1)) {
    const sci = r[sciCol];
    if (typeof sci !== 'string') continue;
    const traits: Trait[] = [];
    const mass = Number(str(r, 'Mass'));
    if (Number.isFinite(mass) && mass > 0) traits.push({ key: 'mass_g', value: mass, unit: 'g' });
    const habitat = str(r, 'Habitat');
    if (habitat) traits.push({ key: 'habitat', text: habitat });
    const diet = str(r, 'Trophic.Niche');
    if (diet) traits.push({ key: 'diet', text: diet });
    const lifestyle = str(r, 'Primary.Lifestyle');
    if (lifestyle) traits.push({ key: 'lifestyle', text: lifestyle });
    const migration = MIGRATION[str(r, 'Migration') ?? ''];
    if (migration) traits.push({ key: 'migration', text: migration });
    result.set(sci.replace(/_/g, ' '), traits);
  }
  return result;
}
