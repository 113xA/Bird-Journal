# Architecture

## Overview

Local-first Expo app (SDK 58, Expo Router, TypeScript strict). Two SQLite databases on device:

- `reference.db`: read-only, built by `data-pipeline/`, shipped as an asset and replaced on app update. Taxonomy, names, profiles, traits, media metadata, regions, checklists, geometry.
- `journal.db`: the user's data, managed by Drizzle with migrations. Observations, sites, photos, imports, badges, settings.
- `src/shell/`: what stays when the page changes on the web: the sky (3D or painted), the weather, the navigation, and the windows the scene draws as glass. A page calls `useWindows` (through `Page`). In the Android app `Shell` shows the same scene in a web view (`scene/app.html`, from the website) behind one glass window that holds the whole navigator, with a painted sky until it is there or when it cannot come.
- `scene/`: the 3D sky for the web app, its own npm package (three.js, `@takram/three-clouds`, `@takram/three-atmosphere`, both MIT). The phone app does not bundle it: it opens `scene/app.html` of the website. `npm run scene:build` writes `public/scene/` (not in git). `createSky` (interface in `src/shell/scene.ts`) also takes the weather (`src/domain/weather`, `useWeather.web.ts`) and gives the picture shown at the start of the next visit (`src/web/curtain.web.ts`). The page loads `/scene/scene.js` after the list is usable, only on screens wider than 860 px with a mouse. Atmosphere textures are computed in the browser, not downloaded; the total is about 3.9 MB.

The app opens `journal.db` (Drizzle) and the reference DB separately and joins in JS: observations hold taxon and region ids, and the screens look up the few taxa they show. No `ATTACH`, so the web build (core DB deserialized in memory, journal in OPFS) works the same way. User data never lives in the reference DB, so a data update never touches sightings.

## Repository layout

```
src/
  app/                 Expo Router routes only (thin: read params, render a feature screen)
  features/<name>/     screens, components and hooks for one feature
    birds (the list of all birds, the main tab)  journal (route /journal)  observe  catalogs  species  map  stats  rarity  badges  wrapped  io  settings
  domain/              pure TypeScript, no React or Expo imports, fully unit-tested
    taxonomy  lifelist  search  geo  stats  rarity  badges  wrapped  importers  backup
  db/                  journal schema (Drizzle), migrations, reference-db access, repositories
  ui/                  design tokens (docs/DESIGN.md), primitives: Text, Ring, Row, Sheet, Button
  i18n/                i18next setup, fr.json (default), en.json
data-pipeline/         Node + TypeScript (tsx, node:sqlite). Stages write data-pipeline/out/
scene/                 The 3D sky, its own npm package (see Overview)
.maestro/              Maestro flows
docs/                  PLAN_V2 (current plan), DESIGN, ARCHITECTURE, MILESTONES
```

Imports use `@/` (maps to `src/`). Feature code may import `domain`, `db`, `ui`, `i18n`; `domain` imports nothing from the app.

## reference.db schema (built by the pipeline)

| Table             | Key columns                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `meta`            | `key`, `value` (pipeline version, taxonomy name + version, build date)                                                                                                                                                                                                                                                                                                                 |
| `source`          | `id`, `name`, `url`, `license`, `attribution`, `retrieved_at`                                                                                                                                                                                                                                                                                                                          |
| `taxon`           | `id` (backbone id), `rank` (species, subspecies, group, spuh, hybrid, domestic), `parent_id`, `sci`, `name_fr`, `name_en`, `order_sci`, `family_sci`, `family_fr`, `family_en`, `sort_order`, `iucn` (LC…CR, DD, NE), `wp_status` (regular, accidental, null), `profile_level` (full, short), `home_id` (country where the species is at home), `home_rarity` (0–100, its score there) |
| `taxon_alias`     | `taxon_id`, `scheme` (ioc, clements, ebird_code, faune_france, synonym), `value`                                                                                                                                                                                                                                                                                                       |
| `search_term`     | `taxon_id`, `lang`, `term_norm` (lowercase, no accents), `weight`                                                                                                                                                                                                                                                                                                                      |
| `trait`           | `taxon_id`, `key` (length_cm, wingspan_cm, mass_g, clutch, incubation_d, fledging_d, broods), `min`, `max`, `unit`, `source_id`                                                                                                                                                                                                                                                        |
| `profile_section` | `taxon_id`, `section` (identification, voice, habitat, diet, breeding, migration), `lang`, `text`, `source_id`, `source_url`                                                                                                                                                                                                                                                           |
| `media`           | `id`, `taxon_id`, `kind` (image, audio), `role` (hero, plate, gallery, voice), `url`, `thumb_asset`, `author`, `license`, `license_url`, `source_url`, `is_ai`, `is_nc`, `extra` (json: xc id, type, duration)                                                                                                                                                                         |
| `region`          | `id` (`EU`, `FR`, `FR-IDF`, `FR-75`, `WP`), `level` (continent, country, admin1, admin2, virtual), `parent_id`, `name_fr`, `name_en`, `bbox`                                                                                                                                                                                                                                           |
| `region_geom`     | `region_id`, `geojson` (simplified polygons for offline point-in-polygon)                                                                                                                                                                                                                                                                                                              |
| `region_species`  | `region_id`, `taxon_id`, `status` (resident, breeder, migrant, winterer, vagrant), `scarcity` (0–1), `source_id`, `rarity` (0–100, the one score), `home_id` (nearest home country; null when at home here), `home_km` (distance to it)                                                                                                                                                |
| `region_distance` | `from_id`, `to_id`, `km` (shortest distance between two countries; neighbors 0)                                                                                                                                                                                                                                                                                                        |
| `presence_month`  | `taxon_id`, `region_id`, `m01`…`m12` (percent of peak month, 0–100, GBIF-derived)                                                                                                                                                                                                                                                                                                      |
| `range_cell`      | `taxon_id`, `cell` (1° grid id), `weight`                                                                                                                                                                                                                                                                                                                                              |

## journal.db schema (Drizzle)

| Table          | Key columns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `site`         | `id` (uuid), `name`, `lat`, `lon`, `radius_m`, `created_at`                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `observation`  | `id` (uuid), `taxon_id` (nullable for unmatched imports), `taxon_raw`, `observed_at` (ISO with offset), `lat`, `lon`, `accuracy_m`, `site_id`, `continent_id`, `country_id`, `admin1_id`, `admin2_id`, `count`, `count_present`, `sex`, `age`, `breeding_code`, `behavior`, `notes`, `certainty` (certain, probable, possible), `heard_only`, `is_escape`, `origin` (app, ebird, faune_france, observation_org), `external_id`, `import_batch_id`, `created_at`, `updated_at`, `deleted_at` |
| `photo`        | `id`, `observation_id`, `uri`, `width`, `height`, `created_at`                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `import_batch` | `id`, `origin`, `file_name`, `imported_at`, `rows`, `matched`, `duplicates`, `unmatched`                                                                                                                                                                                                                                                                                                                                                                                                    |
| `name_mapping` | `origin`, `raw_name`, `taxon_id` (user choices reused on later imports)                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `badge_award`  | `badge_id`, `awarded_at`, `observation_id`                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `setting`      | `key`, `value`                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

Region ids on `observation` are resolved once, offline, at save time from `region_geom`, and stored so lists and stats are plain SQL.

## Core rules (domain)

- **Countable sighting**: taxon rank is species (subspecies roll up to `parent_id`), certainty is not `possible`, not an escape, not deleted.
- **Life list**: first countable sighting per species, ordered by date; its position is the ring number.
- **Rarity**: one score, 0–100, in `src/domain/rarity/score.ts` (shared by the pipeline and the app). It is the larger of the scarcity in the place and the distance term, so a bird is rare by being uncommon or by living far away. Levels every 20 points: common, uncommon, rare, very rare, exceptional. A seen bird is scored where it was seen, so the score does not change later.
- **Country of the list**: the position's country, else the last one used (setting `birds.country`), else Belgium.
- **Sightings without a date** have `observed_at` = `''` (no migration). They count in totals, not in yearly figures, and not in the eBird export.
- **Duplicates on import**: same species, same day, within 1 km, or same `origin` + `external_id`.

## Data pipeline

`npm run pipeline -- <stage>` or `npm run pipeline -- all`. Each stage downloads into `data-pipeline/cache/` (gitignored), then writes tables into `data-pipeline/out/reference.db`. Stages are idempotent and record their sources in `source`.
Order: `taxonomy` → `regions` → `wikidata` → `gbif` → `traits` → `wiki` → `media` → `photos` → `voice` → `build` (indexes, search terms, size report, copy to `assets/data/`). `gbif` also computes the distances between countries and each bird's home. `regions` merges the countries that Natural Earth lists twice (Australia, Kazakhstan), so each keeps one name and one outline.
Keys come from `data-pipeline/.env` (gitignored). Stages needing a missing key are skipped with a warning.

## Testing and CI

- Jest (`jest-expo`) + React Native Testing Library. `domain/` and pipeline transforms have unit tests with small fixtures.
- Maestro flows in `.maestro/`, run by hand on a device (not in CI): add a sighting, summary and rarities, the yearly recap, tick a bird in the list.
- GitHub Actions: `lint`, `typecheck`, `test` on every push and PR.
