# Milestones

Each milestone ends with a dev build, green CI and a short note here.

## 1. Europe data pipeline (done)

- `npm run pipeline -- <stage>`: taxonomy, regions, wikidata, gbif, traits, wiki, media, voice,
  build. Sources and licences: README and the in-app Sources screen.
- Output: the reference SQLite DB for Android and the on-demand `public/data/` files for the web.

## 2. Core app (done, 2026-12-16)

- Journal (life list), add a sighting in three taps, species profiles, places with checklist
  progress, Sources screen. French first, English second.
- Backup: ZIP export and import (additive merge, newest edit wins), backup reminder on the web,
  Google Drive backup and restore on the web (app-data folder only).
- Builds: Android APK on EAS (`preview` profile). Web app on Vercel:
  https://bird-journal-chi.vercel.app (`npm run deploy:web`).
- Checks: Jest + RNTL suite passing, tsc, ESLint and Prettier clean, CI green on every commit.
  Self-review done; all findings fixed.
- Verified by hand: the web app on Vercel loads, species search works, and Drive sign-in, backup
  and restore work on localhost and on Vercel.
- Not yet done:
  - Drive on Android. It needs an Android OAuth client, which needs the EAS keystore SHA-1, and
    native sign-in.
  - The Maestro add-flow test. It needs a device or emulator.

## 3. Map and stats (done, 2026-12-16)

- Done: Summary tab; Map tab with clustering and filters on the web and Android (online
  OpenFreeMap basemap); "Show on map" from species pages; offline world basemap on the web
  (zoom 0–5, bundled); Settings > Offline maps downloads area packs from the public maps site
  (first pack: Brussels, z14).
- Packs published: Brussels and Liège (z14).
- Not done: offline packs on Android (the native map needs a connection); Maestro map flow
  (map gestures are not scriptable reliably). Android map build: dcac660c.

## 4. Rarity and badges (done, 2026-12-16)

- Rarity score per sighting (country checklist + IUCN), Raretés view, score on species pages.
- Goals (year/region/life) and 29 badges with progress, dated by the earning sighting.
- Tests: domain (rarity, badges, goals), Raretés and Goals screens; Maestro `bilan.yaml`.

## 5. Wrapped (done, 2026-12-16)

- Yearly recap (up to 8 screens) from Bilan, with a share card exported as a 1080×1350 PNG.
- Checked in Chrome: all screens with two test sightings, and the exported image.
- Tests: recap figures, slide selection, walk-through and share; Maestro `wrapped.yaml` (not run).
- Not checked on a phone yet: the share sheet on Android and in iPhone Safari.

## 6. Import and export (done, 2026-12-16)

- Settings > Import a CSV file: eBird, Faune-France, or any table with columns assigned by hand;
  duplicate check, unknown-name mapping, undo. Exports: full CSV and eBird Record Format.
- Checked in the browser with made-up files: import, re-import (all duplicates), unknown columns,
  name mapping, undo, both exports; 5,000 rows in under a second.
- Not checked: a real export from any of the three services, an upload to eBird, and the file
  picker on a phone.

## 7. World expansion (done, 2026-12-16)

- 11,021 species with a short profile; 10,720 have a photo, 4,885 a French text (the others show
  the English one, marked as such). Checklists for 231 countries and territories, 4,484
  administrative regions, rarity scores everywhere.
- Gaps found when checking milestones 2 to 5 against the brief, now closed: own photos, editing and
  deleting a sighting, typing errors in search, named sites with their species list and top sites,
  map filter by country, range map, own sightings on the species page, first bird and favourite
  family in the recap.
- Checked in the browser: world, Colombia, Libya, Slovenia and Liège lists, misspelled search, a
  sighting with photo and site (add, edit, delete), range map, recap.
- Not checked on a phone: camera and photo library, and the larger database on Android.
- Left: 301 species without a photo, voices outside the Western Palearctic, 679 species in no
  country list (no recent GBIF record).

## 9. The working list (built, 2026-12-22)

Plan: `docs/PLAN_V2.md`. The list of all birds is the main page, on the web and on Android.

- [x] The list of all birds, with search, filters (all, seen, not yet), sort (most common,
      rarest, by family, by name) and the counts per rarity level.
- [x] One rarity score per bird, 0 to 100, from scarcity in the country and distance to the
      nearest home country. Five levels. Replaces the old score everywhere.
- [x] Tick card: date and place filled in, confirm, how many, heard only, past dates, and
      "More details" to the full form. Undo for a few seconds.
- [x] Unticking asks first; a bird with several sightings opens its page.
- [x] Regions and places open from the list. Journal moved to `/journal`.
- [x] Sightings without a date count in totals, not in yearly figures, not in the eBird export.
- [x] Web: the 3D sky, as its own package (`scene/`), loads after the list.
- [x] Tests: the list and its filters, the tick flow and undo, the rarity score, and the counts
      in stats, life list, badges and recap.
- [x] Maestro flow `.maestro/tick-bird.yaml`, written, not run (needs a device).
- [x] Deployment to the web (`npm run deploy:web`).
- [x] Real weather in the sky, a loading screen, the last sky shown at once, cleaner light at sunset, feathers for the selected list (2026-12-22).
- [ ] A check on a phone, and the frame rate on a visible window.

## 10. The look everywhere (built, 2026-12-22)

- [x] One sky for the whole web app (`src/shell`): it no longer reloads from page to page, the
      glass flows to the windows of the next page, and birds stay on the edges.
- [x] New look: species, journal, map, summary, rarities, badges and goals, places, sites, add,
      one sighting, import, settings, sources, recap. Day and night.
- [x] The photo grows from the list into the species page. The sky climbs to the rarity of the bird.
- [x] The recap climbs from the trees to space. The shared image has the new colors.
- [x] New palette, type and components on the phones too (not seen on a device yet).
- [ ] The page of one site was not looked at with data.

## 11. Phones (web part built, 2026-12-22)

- [x] Web app on a phone: the 3D sky, one window per page, six icons at the bottom, upright and on
      its side. Painted sky where the device cannot keep up.
- [x] Windows closer together, glass that keeps its shape between pages, a button to see the view.
- [ ] Seen on a real iPhone: only a narrow desktop browser was tested.
- [x] Android: the sky behind the app, one glass window, the same six ways, the button to see the
      view, vibration on ticks. Looked at in a browser with the native screens.
- [x] Touch screens show the sky as a picture with live birds, weather and glass over it.
- [ ] Smooth on a real iPad: only measured on the development PC.
- [x] Birds on the windows do things alone and together; feathers can be caught on every page.
- [ ] Android: seen on a real phone (smoothness, map corners, back gesture).
