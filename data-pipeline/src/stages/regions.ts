import type { DatabaseSync } from 'node:sqlite';

import turfBbox from '@turf/bbox';
import simplify from '@turf/simplify';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';

import { inTransaction, upsertSource } from '../lib/db.ts';
import { cachedJson } from '../lib/http.ts';
import {
  type Admin1Props,
  countriesWithFullRegions,
  countryCode,
  type CountryProps,
  type Geom,
} from '../lib/regions-helpers.ts';

const NE_BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
const SOURCE_ID = 'natural-earth';

/** Classic Western Palearctic (BWP) approximated by whole countries. See DECISIONS.md. */
export const WP_COUNTRIES = new Set(
  (
    'AL AD AT BY BE BA BG HR CY CZ DK EE FO FI FR DE GI GR HU IS IE IT XK LV LI LT LU MT MD MC ' +
    'ME NL MK NO PL PT RO RU SM RS SK SI ES SJ SE CH UA GB VA ' +
    'MA EH DZ TN LY EG MR CV ' +
    'TR SY LB IL PS JO IQ KW SA GE AM AZ KZ'
  ).split(' '),
);

const CONTINENTS: Record<string, { id: string; fr: string; en: string }> = {
  Europe: { id: 'C-EU', fr: 'Europe', en: 'Europe' },
  Asia: { id: 'C-AS', fr: 'Asie', en: 'Asia' },
  Africa: { id: 'C-AF', fr: 'Afrique', en: 'Africa' },
  'North America': { id: 'C-NA', fr: 'Amérique du Nord', en: 'North America' },
  'South America': { id: 'C-SA', fr: 'Amérique du Sud', en: 'South America' },
  Oceania: { id: 'C-OC', fr: 'Océanie', en: 'Oceania' },
  Antarctica: { id: 'C-AN', fr: 'Antarctique', en: 'Antarctica' },
};

function compact(f: Feature<Geom>, tolerance: number): { geojson: string; bbox: string } {
  const s = simplify(f, { tolerance, highQuality: false });
  return {
    geojson: JSON.stringify(s.geometry, (_k, v: unknown) =>
      typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v,
    ),
    bbox: JSON.stringify(turfBbox(s).map((n) => Math.round(n * 1e4) / 1e4)),
  };
}

export async function runRegions(db: DatabaseSync): Promise<void> {
  const countries = await cachedJson<FeatureCollection<Geom, CountryProps>>(
    `${NE_BASE}/ne_10m_admin_0_countries.geojson`,
  );
  const admin1 = await cachedJson<FeatureCollection<Geom, Admin1Props>>(
    `${NE_BASE}/ne_10m_admin_1_states_provinces.geojson`,
  );

  const insertRegion = db.prepare(
    `INSERT OR REPLACE INTO region (id, level, parent_id, name_fr, name_en, bbox) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const insertGeom = db.prepare(
    `INSERT OR REPLACE INTO region_geom (region_id, geojson) VALUES (?, ?)`,
  );

  inTransaction(db, () => {
    db.exec(`DELETE FROM region_geom;
             DELETE FROM region WHERE level = 'admin2';
             DELETE FROM region WHERE level = 'admin1';`);
    upsertSource(db, {
      id: SOURCE_ID,
      name: 'Natural Earth',
      url: 'https://www.naturalearthdata.com/',
      license: 'Public domain',
      attribution: 'Made with Natural Earth.',
    });
    for (const c of Object.values(CONTINENTS))
      insertRegion.run(c.id, 'continent', null, c.fr, c.en, null);
    insertRegion.run('WP', 'virtual', null, 'Paléarctique occidental', 'Western Palearctic', null);

    const codes = new Set<string>();
    for (const f of countries.features) {
      const code = countryCode(f.properties);
      const continent = CONTINENTS[f.properties.CONTINENT];
      if (!code || !continent) continue;
      const { geojson, bbox } = compact(f, 0.01);
      const en = f.properties.NAME_EN ?? f.properties.NAME;
      insertRegion.run(code, 'country', continent.id, f.properties.NAME_FR ?? en, en, bbox);
      insertGeom.run(code, geojson);
      codes.add(code);
    }

    // Where every Natural Earth unit of a country names its region (FR, ES, IT), the units
    // (départements, provincias, province) become admin2 under that region (admin1). Elsewhere
    // than in the Western Palearctic those regions are statistical (US "Northeast"): left out.
    // The translated names sometimes repeat (Latvia: the planning region; "Washington" for D.C.):
    // then the local name tells the units apart.
    const uses = new Map<string, number>();
    const countKey = (p: Admin1Props, lang: 'name_en' | 'name_fr') =>
      `${lang}/${p.iso_a2}/${p[lang]}`;
    for (const { properties: p } of admin1.features)
      for (const lang of ['name_en', 'name_fr'] as const)
        uses.set(countKey(p, lang), (uses.get(countKey(p, lang)) ?? 0) + 1);
    const unitName = (p: Admin1Props, lang: 'name_en' | 'name_fr') =>
      ((uses.get(countKey(p, lang)) ?? 0) > 1 ? p.name : p[lang]) ?? p.name;
    // One id per region name: Latvia's units carry different codes, Ceuta and Melilla share one.
    const regionIds = new Map<string, string>();
    const fullRegionId = (country: string, region: string, code: string) => {
      const key = `${country}/${region}`;
      const id = regionIds.get(key);
      if (id) return id;
      const taken = new Set(regionIds.values());
      const fresh = taken.has(`R-${code}`) ? `R-${code}.${region}` : `R-${code}`;
      regionIds.set(key, fresh);
      return fresh;
    };
    const twoLevel = countriesWithFullRegions(admin1.features.map((f) => f.properties));
    for (const f of admin1.features) {
      const p = f.properties;
      if (!codes.has(p.iso_a2) || !p.iso_3166_2) continue;
      // A few slivers have no name at all.
      const en = unitName(p, 'name_en');
      if (!en) continue;
      const fr = unitName(p, 'name_fr') ?? en;
      const wp = WP_COUNTRIES.has(p.iso_a2);
      const { geojson, bbox } = compact(f, wp ? 0.005 : 0.01);
      if (wp && twoLevel.has(p.iso_a2) && p.region_cod && p.region) {
        const regionId = fullRegionId(p.iso_a2, p.region, p.region_cod);
        insertRegion.run(regionId, 'admin1', p.iso_a2, p.region, p.region, null);
        insertRegion.run(p.iso_3166_2, 'admin2', regionId, fr, en, bbox);
      } else {
        insertRegion.run(p.iso_3166_2, 'admin1', p.iso_a2, fr, en, bbox);
      }
      insertGeom.run(p.iso_3166_2, geojson);
    }
  });
}
