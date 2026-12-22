# Decisions

Log of product and technical decisions. Newest at the bottom of each section.

## Setup

- Project lives in `C:\Users\alex1\dev\bird-journal`, git repo, private GitHub repo for CI (user has GitHub; Expo account to create).
- Test devices: Android phone first. iOS later (no Apple Developer account yet; iOS builds via EAS cloud).
- App name: "Bird Journal" in both languages. Bundle ID proposed: `com.birdjournal.app` (to confirm before first EAS build).

## Distribution and licenses

- Personal use now; a free store release must stay possible.
- Accepted everywhere: CC0, CC BY, CC BY-SA, public domain. NC content (e.g. most xeno-canto audio) allowed but flagged per item (`licenseNC = true`) so a single switch can drop it.

## Taxonomy

- Verify IOC status first. If IOC is frozen, AviList is the backbone. CINFO French names kept. IOC and Clements/eBird crosswalks kept for imports.
- Life list counts full species only. Subspecies, spuhs, hybrids, escapes are stored, not counted. Heard-only counts. Certainty "possible" does not count.

## Rarity

- One score, 0–100 (2026-12-21, replaces the 50/30/20 mix of scarcity, status and IUCN): how rarely the species is recorded in the country, or how far the nearest country is where it lives, whichever is higher. Formula in `src/domain/rarity/score.ts`, shared by the pipeline (which stores it per country) and the app. Levels every 20 points: common, uncommon, rare, very rare, exceptional.
- Home: a species lives in a country when its share of the bird records there is at least 1/100 of its share in its best country with a million records or more, and at least 1/1000 of its best country with 10,000 or more; never on fewer than 5 records. One threshold on all countries failed: a trip to one marsh in Chad made the Black Stork a stranger in Belgium. A plain count failed too: 395 records of lost American Robins in Britain.
- Distance: outline to outline between countries, on a 0.2° grid. Under 25 km counts as neighbors (0 km). Parts more than 2,000 km from a country's main land are left out: French Guiana is not in France's records.
- A sighting is rated where it happened, so its score does not change later. A species never recorded in that country is rated by distance alone. The World list rates each species in the country where it is the least scarce.
- A species ranks by its rarest sighting. IUCN status is shown on its own, no longer part of the score.
- Checked for Belgium: Wood Pigeon 0, Canada Goose 1, Short-eared Owl 21, Snowy Owl 40, Great Grey Owl 66, Blue Jay 98, American Robin 98.

## Content

- Phase 1 scope: classic Western Palearctic (BWP boundaries). Full profiles for regular species, short profiles for accidentals.
- Numbers from open trait datasets (AVONET, Amniote life-history DB; licenses to verify). Narrative = attributed Wikipedia excerpts, FR first, EN fallback. Missing data shows "Not available".
- Checklist denominators: regular species by default, "incl. vagrants" toggle. Source: eBird region species lists (terms to verify), mapped to the backbone.
- Range maps and monthly presence derived from GBIF occurrences, labeled as such.

## Images and audio

- Hero image order: best Wikimedia Commons photo (Quality/Featured preferred), then a public-domain plate, then AI fallback.
- AI budget is €0 for now. Commons + public-domain plates should cover the Western Palearctic. AI fallback is deferred to the world milestone and must use a free option (free API tier or local generation); every AI image keeps the "AI illustration" badge.
- Offline: text and thumbnails bundled; full images and 2–3 recordings per species cached on view; optional region pack download (hosted on GitHub Releases).

## API keys

- User has no keys yet. At milestone 1, Claude opens the sign-up pages (eBird, xeno-canto, IUCN Red List); the user sets passwords, completes verification, and pastes keys into `data-pipeline/.env` (gitignored), never into chat. CI uses GitHub Actions secrets. The app ships no keys.

## Locations and maps

- Levels: world > continent > country > region (admin-1) > site; département as an optional level for France. "Western Palearctic" as a virtual catalog. Natural Earth polygons bundled.
- Custom named sites with a radius; new sightings within 200 m attach automatically.
- Sightings at sea: country if inside its EEZ (Marine Regions, license to verify), else "At sea" + ocean name.
- MapLibre; bundled low-zoom world basemap for offline; OpenFreeMap tiles online.

## Observations, backup, badges, process

- Required: species, date/time (auto), location (auto GPS, editable). Optional: count, sex/age, breeding code (EBCC), behavior, notes, photos, certainty, heard only.
- Backup: ZIP export/import (JSON + photos) via the share sheet. No backend for now.
- Badges: Claude proposes ~25 in the design plan, user edits.
- Import parsers built from format docs; user supplies sample exports at milestone 6.
- After schema approval, milestones chain while CI is green; a short report at the end of each.

## Design

- See `docs/DESIGN.md`.
- 2026-12-21: Feather look dropped at the user's request. Replaced by a photorealistic 3D sky and liquid glass windows. The glass is drawn in the 3D scene, because browser glass effects do not bend edges in every browser. See `docs/PLAN_V2.md`.

## Data sources (checked 2026-12-12)

- IOC World Bird List ended at v15.2 (April 2026). Backbone is **AviList v2026** (20 Oct 2026, CC BY 4.0). French names come from the IOC 15.2 multilingual file (CC BY 3.0), matched by scientific name.
- Taxonomy built from AviList v2026 (2026-12-13): species and subspecies; species declared "Extinct" are left out (possibly extinct ones stay). French names: exact scientific-name match with IOC 15.2, else a genus move (same epithet, same family, one unclaimed IOC entry). Splits and lumps get no French name rather than a borrowed one.
- IUCN category comes from AviList (BirdLife Oct 2025 codes); Wikidata P141 only fills gaps. AviList range text (English only) becomes the profile "range" section. Clements and BirdLife English names are extra search terms for imports.
- Both sites block scripted downloads, so their files are saved by hand into `data-pipeline/manual/`.
- IUCN Red List terms forbid redistribution. IUCN status comes from Wikidata P141 (CC0) instead; no IUCN key needed.
- eBird data is non-commercial with no redistribution. Country species lists and occurrence status are derived from GBIF occurrence facets (open, no key) instead; eBird is optional for cross-checks.
- Wikimedia asks apps not to hotlink at scale. The pipeline downloads standard-width thumbnails (330 px list, 1280 px hero) and hosts them with the data packs; author and license stored per image.
- xeno-canto API v3 needs a key that must not ship in the app. The pipeline fetches recording metadata; audio hosting is decided at the voice stage. This is the only key needed now.
- Image generation: Gemini free tier has no image models; Cloudflare Workers AI free tier is the €0 option, deferred to the world milestone.
- Marine Regions EEZ (CC BY 4.0) asks not to re-host files; the app bundles derived simplified shapes only. Decided at milestone 2.
- Regions: Natural Earth v5 (public domain). Where every unit of a country names its region (FR, ES, IT), regions are admin-1 and départements/provinces admin-2; elsewhere Natural Earth admin-1 units are admin-1. Ceuta and Melilla share one region code in Natural Earth (known quirk).
- Western Palearctic is approximated by whole countries (list in `data-pipeline/src/stages/regions.ts`).
- GBIF stage (records since 2000): species lists, rank-based scarcity (0 = most recorded, 1 = least), monthly presence corrected for monthly effort, and a derived status per region. Vagrant = fewer than max(25, 2 per million bird records); otherwise winter (Dec–Jan) and June presence ≥ 0.25 decide resident / breeder / winterer / migrant. Shown in the app as "derived from GBIF records".
- WP aggregate uses a GBIF polygon (`WP_POLYGON` in `data-pipeline/src/stages/gbif.ts`), not a sum of countries, so Siberian and Central Asian species are not counted as WP. Europe uses GBIF `continent=EUROPE`. Greenland is not WP.
- Range maps: GBIF density map tiles online, cached on view; no precomputed range cells for now.
- Region (admin-1/admin-2) catalogs show species counts without a checklist denominator for now; denominators exist for countries, Europe and WP.

## Pipeline, 2026-12-13

- GBIF keys not linked by Wikidata are matched by name: exact, then lump (GBIF species = one of our subspecies, same genus, rolls up to the parent), then genus move (same epithet and family, unique). Counts are summed per taxon. Unmatched WP records: 0.05%.
- Commons images: only CC0, public domain, CC BY and CC BY-SA (no NC/ND), JPEG or PNG. Hero image loads online at 1280 px through Special:FilePath. WP species get a 120 px thumbnail stored as a BLOB in the `thumb` table, not as separate asset files.
- App database: `assets/data/reference.db`, built by the `build` stage (VACUUM INTO, about 50 MB; range text 12 MB, region shapes 7 MB, thumbnails 6 MB). It is gitignored. How EAS cloud builds get it is decided at milestone 2's first dev build.
- Monthly presence is stored as integer percent of the peak month (0–100).
- Voice: xeno-canto API v3, best song and best call (quality A, else B) per WP species, streamed on demand, never bundled. 98% are CC BY-NC-SA, flagged `is_nc = 1`: fine for personal use; a store release must hide them or get recordists' permission. The API key is redacted from cache file names and error messages.

## Distribution, 2026-12-13

- No paid Apple developer account. Android: APK built with EAS, shared by link. iPhone: the same Expo codebase as a web app (PWA) on Vercel, added to the home screen. TestFlight stays possible later without a rewrite.
- Web data loads on demand. A small core DB (taxonomy, search, region list) loads first. Profiles, region shapes, thumbnails and traits are static per-species and per-region JSON files from the pipeline, fetched when opened. A service worker caches them, versioned by build hash, so only changed files download after an update. Local journal on web: expo-sqlite (wasm, OPFS) with COOP/COEP headers on Vercel.
- Offline maps on web and Android: MapLibre with OpenStreetMap vector tiles as PMTiles (Protomaps basemap, ODbL). A low-zoom world map is bundled. Detailed area packs (about 100 MB max) are downloaded on request and stored on device: OPFS on web, the file system on Android. Packs are hosted on GitHub Pages in the separate public repo https://github.com/113xA/Bird-Journal-Maps (free, range requests, CORS); the app repo stays private. Replaces the earlier OpenFreeMap choice.
- Cloud backup: Google Drive appDataFolder (each user's own Drive, private app folder, no server), on web and Android, automatic and manual. Needs a free Google Cloud OAuth client that the owner creates once. Export to a ZIP file stays available. iOS web storage can be evicted, so the app reminds users to back up.

## App, 2026-12-13

- Both databases open asynchronously in `DataProvider` (the web SQLite worker is not ready at module load); screens get them through `useReference()` and `useJournal()`.
- Web cross-origin isolation: `public/sw.js` adds COOP/COEP to same-origin responses, because the Expo dev server does not send them for the HTML page. The page reloads once under the worker if needed. Vercel also sends the headers (`scripts/vercel-output.ts`). The same worker caches versioned `/data/` files forever and keeps an offline copy of the app shell.
- Web deploys are built locally (`npm run deploy:web`), because `public/data/` comes from the pipeline and is not in git. `scripts/vercel-output.ts` writes Vercel's Build Output API layout directly and `vercel deploy --prebuilt` uploads it; `vercel build` is not used because it fails on Windows (EPERM creating symlinks for its builders) and has nothing to build. The year-long cache header applies only to `/data/` files that exist, so a missing file's 404 is never cached.
- Search: exact name first, then any word that starts with the query; ties go to Western Palearctic species, then the commonest (WP scarcity). Spaces and hyphens are ignored, so "rouge-gorge" finds IOC's "Rougegorge".
- Add flow: tap +, tap a species (likely-here list for the current country and month, or search), tap Save. Position, time and count 1 are filled in; details are optional. A new species shows its life-list ring in Loriot yellow.
- Catalog progress counts regular species only by default (vagrants toggle). Sub-regions without a checklist show a plain species count.
- AVONET categorical traits are translated in the app (`species.values`), with the raw value as fallback.

## Backup, 2026-12-16

- Backup file: a ZIP holding `journal.json`, a versioned snapshot of every journal table. Photos are files in the same ZIP.
- Import merges and never deletes: missing rows are added; for sightings and sites the newer `updatedAt` wins, so soft deletes travel too. Settings and name mappings keep the local value on conflict. A backup from a newer app version is refused.
- The same snapshot format will feed the Google Drive backup (appDataFolder), which waits for the owner's OAuth client.
- Web: the app asks the browser for persistent storage when a sighting is saved or exported, and the Journal shows a reminder when changes are not exported (never exported, or last export older than 30 days with newer changes).
- Drive on web: OAuth implicit flow by full-page redirect to `/oauth` (a popup cannot talk back to a cross-origin isolated page). Token in sessionStorage only, about one hour; scope `drive.appdata` only. Web client ID (public, not a secret) is in `googleAuth.web.ts`, overridable with `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Google Cloud project `bird-journal-517909`, consent screen in Testing mode: only listed test users (max 100) can sign in.
- Drive on Android: Google sign-in through the platform account picker, once the owner's Android OAuth client exists (needs the EAS signing key's SHA-1).
- Safari has no COEP `credentialless`. The service worker sends `require-corp` to WebKit browsers and refetches cross-origin images with CORS plus a CORP header (Commons `Special:FilePath` links resolved through the Commons API). xeno-canto sends no CORS headers, so on Vercel `/xc/` proxies it same-origin for Safari; recordist and licence stay shown.

## Web hosting, 2026-12-16

- Production web app: https://bird-journal-chi.vercel.app (Vercel project `bird-journal`, Hobby). The Google web OAuth client lists this origin and `/oauth` redirect next to `localhost:8081`.
- Opening SQLite retries for a moment when the OPFS file is still locked. After the Google sign-in redirect, the previous page's worker can hold the file's sync access handle briefly.
- Leaving the page (Google sign-in or `pagehide`) stops its workers, so the journal file is free on the way back: Safari can keep the old page in memory with the file still open. The "other tab" screen shows only after a reload caused by another tab, and opens the app by itself once that tab is closed (2026-12-22).

## Map and stats, 2026-12-16

- Map: maplibre-gl 6 on the web, @maplibre/maplibre-react-native 11 (MapLibre Native 13.6, PMTiles support) on Android, behind one `SightingsMap` props type. Online basemap: OpenFreeMap "Liberty" (OpenStreetMap data); its attribution shows on both maps.
- Sightings are one clustered GeoJSON source (radius 50, clusters up to zoom 14). Lifers are gold. Tapping a cluster zooms in; tapping a point opens the species. Filters: year chips, and a species filter from the species page.
- Each map writes its layer specs inline: maplibre-gl and MapLibre Native pin different style-spec majors (27 and 26), so shared typed specs do not compile. Colours and ids are shared.
- The maplibre-gl web worker is copied to `public/maplibre/<version>/` on postinstall, because Metro does not serve the file maplibre-gl expects next to its module.
- Stats (Summary tab): totals (species, sightings, countries, days in the field), by year (species, lifers, sightings), species per month for a chosen year, life list size at each year end, top 10 countries. Computed in memory from the journal; plain view bars, each row readable by screen readers. No chart library.
- Web: if the service worker cannot register but the host headers already isolate the page, the app runs without the offline cache.

## Offline maps, 2026-12-16

- Basemap data: Protomaps daily build (OpenStreetMap, ODbL), cut with the `pmtiles` CLI. Style: `@protomaps/basemaps` (light/dark, FR/EN labels). Fonts: Noto Sans Regular/Medium/Italic (OFL); sprites: Protomaps v4 (MIT). All attributions show on the map and in the maps repo README.
- Hosting: public repo 113xA/Bird-Journal-Maps on GitHub Pages (https://113xa.github.io/Bird-Journal-Maps/). Range requests and CORS work there. `manifest.json` lists the basemap build, glyphs, sprites and packs. The app repo stays private.
- World basemap: zoom 0–5, 15 MB. The web deploy copies it, the fonts and sprites into `public/maps/<build>/` (`scripts/fetch-maps.ts`), so the app serves them from its own origin; the service worker caches them as fetched and the map warms that cache while online.
- Packs: one PMTiles file per area, at most 100 MB (GitHub's file limit), whole site under about 1 GB (Pages limit). So packs are small areas (a city or nature reserve at z14 is 10–150 MB; a whole country at z13 is GBs). Build with `scripts/build_pack.py` in the maps repo. First pack: Brussels, z14, 14 MB.
- Web storage for packs: the Cache API (OPFS writes from the main thread do not work in Safari). The map reads each pack as a whole `File` through pmtiles' `FileSource`.
- Switching: online, the map uses OpenFreeMap; when the browser reports offline (or with `?offline` in the address), it switches to the offline style: world basemap plus packs from zoom 6. Cluster counts use Noto Sans Bold online and Noto Sans Medium offline (no Bold offline).
- Android: offline packs come later (expo-file-system + `pmtiles://file://`); the native map stays online for now.

## Rarity, goals and badges, 2026-12-16

- Bilan has three views: Chiffres (numbers), Raretés, Badges (goals on top). The view is a route param (`/stats?view=rarities`), so the species page links straight to it.
- Raretés lists species by their rarest sighting with the score, the "why" line, date and country; "How it is calculated" spells out the formula and links to sources. The species page shows the same score.
- Goals: N species, optionally in one year and/or one region (continent or country the user has sightings in). Stored in a new `goal` table (soft delete), included in backups.
- Badges: 29, from the design list. "Raptors" = Accipitriformes + Falconiformes; "waders" = the Charadrii families plus sandpipers and coursers; "all European owls" = Strigiformes in the Europe checklist that are not vagrants (13 today). "Before 6:00" uses the sighting's local time. Each badge is dated by the sighting that earned it, found by replaying sightings in time order, so imports earn badges on their real dates.
- A badge earned since the last visit shows "Nouveau" in oriole yellow (the "new for you" colour). It is stored in `badge_award` when the Badges view closes, so it is new once.

## Wrapped (yearly recap), 2026-12-16

- Opens from Bilan > Chiffres for the picked year (`/wrapped/2026`), any year with sightings, at any time of the year. Up to 8 screens: intro, new species, rarest bird, months and best day, most-seen species, places, badges, share card. Screens with nothing to show are skipped. Every figure comes from the journal.
- Share image: a 1080×1350 PNG (4:5) of the last card, with text and colour only. No species photo on it: most are CC BY-SA or NC and would need a credit and compatible terms wherever the image is posted. The in-app "rarest bird" screen shows the photo with its author and licence.
- Capture: react-native-view-shot (html2canvas-pro on the web). Android and iOS open the share sheet; browsers share the file where they can and download it otherwise.
- Animations use Reanimated entrances, which follow the system's reduced-motion setting. Jest replaces Reanimated with a small stand-in (`jest.setup.js`) because the library's own mock fails under jest-expo.
- Reason lines put the country in brackets ("Erratique (Portugal)"): French prepositions depend on the country (en, au, aux). A species in the most-recorded third of a country's list reads "Souvent observé", the middle third "Assez peu observé".
- `public/index.html` is customised to opt out of Dark Reader (`darkreader-lock`): it recoloured the app, which has its own dark theme.

## Import and export, 2026-12-16

- Reads comma, semicolon or tab separated text (UTF-8, UTF-16, Windows-1252). Excel workbooks are refused with advice to save as CSV: one parser to trust, no extra dependency.
- eBird columns come from third-party descriptions of "Download My Data"; Faune-France columns from its export guide (March 2020, appendix 1). Observation.org publishes no column list. A file that is not recognised opens a screen where the user says which column is which, so a changed or unknown format still imports.
- Nothing is saved before the user has seen the counts and the first rows. Every row left out is counted with its reason: no readable date, no name, not identified to species (sp., hybrids, slashes), count of zero (Faune-France records absences), second-hand.
- Names match on the Latin name, then its species part, then the common name. A name shared by several species is never guessed: the user picks, with species of the same epithet suggested, and the choice is stored in `name_mapping`.
- Duplicates: the external id decides between two records of the same service (an eBird id is submission + name, since a submission is a whole checklist). Otherwise same species, same day, within 1 km. Two lines of one file are both kept unless identical.
- Times are kept as written, with the device's offset on that day: the files carry no time zone and the app never converts them. A row without a time is stored as a date alone.
- Named places with coordinates become sites (reused within 200 m).
- Each import is a batch that can be undone; its file can then be imported again.
- Export: a full CSV for spreadsheets (text that looks like a formula gets an apostrophe), and eBird's 19-column Record Format as incidental records, without uncertain sightings or ones that came from eBird. Faune-France takes no bulk upload from members, so there is no export for it.

## World, 2026-12-16

- Country checklists for 231 countries and territories come from GBIF counts, as in Europe. GBIF returns at most 1,000 values per request, so the stage pages through them.
- Status needs data. Under 40 records for a species in a country the status is "not available", never guessed. The vagrant threshold scales with the country's number of records, so countries with few observers do not list nearly everything as a vagrant.
- In the Western Palearctic list a species needs at least 200 records: below that, most are escapes or misplaced points. Countries have no such floor.
- Regional lists below the country level are not built: a region shows what the user saw there, without a target.
- Photos: Commons first, then iNaturalist (CC0, BY, BY-SA preferred, then non-commercial ones, marked as such; never no-derivatives).
- A Commons picture that Wikidata gives to several species is used for none of them: it cannot be right for all (one was a coin).
- No AI illustrations for now, against the original plan: a generated picture of a little-known species can show the wrong plumage and would break the "never invent facts" rule. Those species show a placeholder.
- Voices stay limited to Western Palearctic species for now.
- Range map: GBIF's own map tiles, online only. It shows records, including escapes and vagrants, and its caption says so.
- All Wikipedia texts ship in the Android app (the database is 119 MB, about 32 MB compressed). The web loads them per species.
- Natural Earth region names that repeat within a country use the local name; units without a name are left out.

## Own photos, sites and editing, 2026-12-16

- A photo is stored inside the journal as a JPEG of at most 1280 px, without its metadata. It follows every backup: the ZIP holds it as `photos/<id>.jpg`.
- Removing a photo empties its row instead of deleting it, so restoring an old backup does not bring it back. Deleting a sighting empties its photos too.
- A sighting can be edited or deleted from the species page. Species and position stay fixed: a wrong species is a new sighting.
- Typing a name in "Site name" reuses the site of that name nearby, or creates it at the sighting's position.
- Search first looks for exact word starts; only when nothing matches does it tolerate typing errors.
- New direction (2026-12-21): the main page becomes the list of all birds, ticked and counted. One rarity score per bird (how uncommon, plus distance from home). See `docs/PLAN_V2.md`.
- Android keeps at least 24 dp free at the bottom: a Samsung phone reported no space for its gesture bar.

## Working list, 2026-12-22

- 2026-12-22: The main tab is the list of all birds. The journal moved to `/journal`; Places has no tab and opens from the list ("Regions and places"). The Android app shows the full list without the 3D sky.
- 2026-12-22: The 3D sky is its own package in `scene/` (three.js, `@takram/three-clouds`, `@takram/three-atmosphere`, MIT), so three.js never reaches the phone app. The page loads `/scene/scene.js` after the list is usable, and only on screens wider than 860 px with a mouse. Otherwise, or without WebGL, a painted sky shows. The phone version waits for milestone 11.
- 2026-12-22: Atmosphere textures are computed in the browser instead of downloaded (an 8 MB file before). The scene totals about 3.9 MB.
- 2026-12-22: A sighting without a date has `observed_at` = `''`. No migration: the sighting counts in totals, not in yearly figures, and not in the eBird export.
- 2026-12-22: The country used by the list: the position's country, else the last one used (setting `birds.country`), else Belgium.
- 2026-12-22: The web core database keeps the main photo of every species, with its author and license.
- 2026-12-22: Natural Earth lists Australia and Kazakhstan twice (Ashmore and Cartier Islands, Baikonur). The last entry used to replace the country's name and outline. The two are now merged (`mergeCountries` in `data-pipeline/src/lib/regions-helpers.ts`).

## Weather and loading, 2026-12-22

- 2026-12-22: The sky on the web shows the real weather: cloud cover, rain, snow, fog, wind, lightning and snow on the ground. Source: Open-Meteo (free for non-commercial use, no key, CC BY 4.0, credited under Settings, Sources). Only a position rounded to 0.1 degree (about 10 km) is sent. It is asked every 15 minutes while the page is visible. Without a position or a connection: the last weather if younger than 3 hours, else a fair day.
- 2026-12-22: Rain, snow and fog stay below the clouds: climbing to the rarer birds leaves them behind. Lightning is two soft pulses every 5 to 16 seconds, never a fast flicker, and none of it moves with "reduce motion". Thunder has no sound until milestone 13.
- 2026-12-22: The page never shows windows on an empty sky. A picture of the sky is kept in `localStorage` for each three hours of the day (about 80 kB each, 8 at most) and shown at once on the next visit, until the 3D sky fades in. Without one, a loading screen (`#curtain` in `public/index.html`, there before the app) stays until the sky is drawn, 10 seconds at most after the list is ready.
- 2026-12-22: A caught feather leads to a bird that lives where the selected list is about, not seen yet, and common or uncommon. If none is left: the rarer ones, then the visitors.
- 2026-12-22: The haze takes its color from a small strip of sky gathered above the horizon, smoothed over time. It was read column by column before, so towers and trees drew stripes in it. Clouds are drawn at half resolution: along the skyline they are filled in from the same side of the edge (`scene/src/mend.ts`), else the bright sky showed as an outline.
- 2026-12-22: Under a closed sky the land gets even, gray light: no rays, no orange glow from a low sun behind the clouds. After sunset the sky keeps lighting the land, and lamps, stars and moon are set against the exposure, so the lens no longer has to go dark for half an hour between sun and moon: it blinks for about two seconds.
- 2026-12-22: One tab at a time has the journal, because browsers allow one open handle on its file. The newest tab takes it (Web Locks, `steal`); the older one reloads into a page with "Continue here". Text typed there and not saved is lost.

## The look everywhere, 2026-12-22

- The sky, the glass and the navigation of the web app live above the router (`src/shell`), once. Pages only say which elements are windows (`useWindows`) and how high they are in the sky.
- Every screen uses `Page` (`src/ui/Page.tsx` on phones, `Page.web.tsx` on the web): an aside and a main part. Two files, because the web version draws windows on glass and the phone version one column.
- The photo flight copies the photo above both pages and animates its box. View Transitions were not used: they show a still picture of the old page, sky included.
- Pages under the one in front are hidden (`.pages [inert]`), as pages are transparent.
- Rarity on a species page: the score of the rarest sighting, else the score in the country the list is set to, else at home. It sets the height of the sky.
- On the web, Settings has no back button: it is in the navigation.
- At night the online map uses OpenFreeMap "Fiord", by day "Liberty". Day or night follows the sky of the app, not the setting of the device.

## Phones, 2026-12-22

- The web app shows the 3D sky on phones too. It starts at a lower resolution without light shafts, and draws at half the frame rate while only the air moves, to save the battery.
- A device that fails to draw the sky (shader error, lost context) or stays above 60 ms a frame falls back to the painted sky. A slow one is not asked again for a week. With data saving on, the sky is not loaded.
- A phone page is one glass window that does not move while its content scrolls: glass that follows scrolled elements would lag one frame behind.
- The windows of a page have a fixed place in the scene (small, large), null when missing. Before, a page with one window took the glass of the small one.
- A page is taken off the document before the next one has its windows. The scene then waits: measuring a detached element gave a window without size and corners that never recovered.
- Android shows the sky of the website in a web view instead of a second 3D engine: the same look, no extra megabytes in the APK, and a better sky without a new build. It needs a connection the first time; the app itself works without. The website learns nothing but the request; Open-Meteo gets the position rounded to 10 km, as on the web.
- On Android the shell draws one window and the navigator lives inside it. Its place never changes, so the glass in the web view and the pages on top cannot drift apart. The stack headers and the tab bar are gone: every page has its own title and way back, as on the web.
- Every tab and page is declared in its layout: this Expo version shows nothing for a route that is not.

## Touch screens, birds together, a shorter form, 2026-12-22

- On touch screens the sky is a picture. The full scene was far too heavy for an iPad. It is now drawn in 30 small steps, kept, and renewed every 4 minutes, on a change of weather or height. Clouds drift by bending the picture; birds, rain, snow, lightning and glass are drawn live over it. One frame costs about 0.5 ms instead of 2.5 ms on the development PC at the same size. Not measured on an iPad.
- A desktop that stays slow switches to the same picture. Only when that is too slow as well does the painted sky come.
- Touch screens get no `backdrop-filter`, no mask on the bird list and no fade on rows that scroll in: the browser would redo each of them for every frame.
- The layer of the perching birds is redrawn only when a bird moves by something that can be seen.
- Birds do things alone (preen, stretch, flutter, sing, wipe the bill, nap) and in pairs (bow, sing in turn, feed, huddle, leap over, chase, quarrel). They stop for food, for a hand and for fear, and fear spreads to the neighbors. A window takes only as many birds as it has room for.
- The feather and the cards lie in a layer above all pages. Before, they belonged to the bird list and were dead on other pages and in the view.
- A bird from another or a forgotten day gets the country you are in, not "not specified". Still empty when no position was ever found.
- The number of individuals is gone from the forms. New sightings are stored as present without a number, the "X" of eBird. Numbers that were imported or entered earlier stay as they are.

## Saving by itself, no more freezes, room for the birds, 2026-12-22

- On touch screens every change of page or height redrew the whole sky in 30 heavy steps, half a second after the last touch, so while the next bird was being ticked. It now waits until the app has been left alone for 4 seconds. On Android the app tells the scene about touches, which never reach its WebView.
- A computer keeps the sky's resolution it settled on for a week. Working it out again on every visit compiled the shaders anew and stopped the page for 1 to 2 seconds each time.
- Lists are read again once per burst of changes (`src/db/useLiveQuery.ts`), not once per changed row as Drizzle's hook does.
- Drive saves by itself on the web: 8 seconds after the last change, when the page is hidden, and when the app opens. Before it writes, it adds what other devices saved there, with the same rules as an import. A copy it cannot read is never replaced.
- This makes Drive a sync between the user's devices. "Restore from Drive" is gone, because it happens when Drive is connected.
- A Google token lasts an hour and there is no server to renew it. While the app opens, or comes back after 5 minutes, it goes to Google and back without a question (`prompt=none`). Not without a connection, not from a form, and at most every 10 minutes. If Google refuses, Settings asks to connect again.
- The token and the account's email are kept in `localStorage`, so that one sign-in covers later visits. The token only reaches the app's own folder on Drive.
- Android still has no Drive: it needs an Android OAuth client made by the owner.
- On phones the levels, the choices and the sorting are behind a "Filters" button. A dot shows that a filter is on.

## Review of the whole app, 2026-12-22

- On the web, everything awaited from the journal goes through SQLite's asynchronous calls (`src/db/journal/client.ts`). Drizzle's synchronous driver failed on results over 1 MB, so a journal of about 4,500 sightings looked empty, and a sighting with a few photos could not be opened. Transactions stay synchronous.
- With 5,000 sightings, opening each tab no longer blocks the page, so the lists do not share one provider: it would add code for nothing that can be measured.
- One goal made every backup unreadable, because its number was checked as a text. Copies made before this can be read again.
- Deleted goals and removed photos now reach the other devices. A photo removed on either side stays removed.
- Before an upload the copy on Drive is checked once more, and merged again if another device saved meanwhile. Two saves within the same second can still collide; the next save repairs it.
- The position is asked again when the app comes back after 5 minutes. Before, a bird ticked the next day got the place where the app was first opened.
- In the full form, a bird from another day gets the country and no position, as when ticking, unless a site is named. Dates in the future are refused.
- Our own CSV keeps "probable" and "possible" when it is imported again. "Heard only" is still not read back.
- A picture of the sky serves for heights up to 1.6 times apart, so the bird list and the other pages share one. Touch screens get the smaller landscape (2,048 instead of 4,096 pixels).
- Until the 3D sky is there, pages always have their frosted windows, also over the last sky.
- A computer that was slow once is tried again after a week, and one that is slow today gets the picture for this visit.
- Left as they are: a wrong species chosen for an imported name cannot be changed later; in the journal, the numbers of a single year count that year only.

## Drive from the first start, and three limits gone, 2026-12-22

- The app asks once, when it first opens, whether to save to Google Drive. "Not now" is kept on that device only, so another device still asks. Settings keeps the same button.
- Drive on Android uses `@react-native-google-signin/google-signin` (free, MIT). Google's page cannot come back to an Android app the way it does on the web without a server, and the phone's own account picker renews its token by itself.
- That library's Expo plugin is left out: without options it sets up Firebase, which this app does not use, and Android needs none of it.
- The Android OAuth client is known to Google by package name and SHA-1. Its ID is not in the app, so a client made later works without a new build. It must be in the same Google Cloud project as the web client, for both to see the same private folder on Drive.
- A species chosen for an imported name can be changed on the import page. The sightings imported under that name change too, except those given another species by hand since. The choice itself does not go to other devices, the corrected sightings do.
- "Heard only" is read back from our own CSV.
- On Android any country's list can be opened, and a bird of another day can be ticked in any country, as on the web.

## Several devices, and a sky that moves on tablets, 2026-12-22

- The long stop after connecting Drive was mostly the sky: signing in reloads the page, and each shader was compiled during the first drawing, which holds up the page. All of them are now compiled in the background first (`scene/src/compile.ts`).
- While it is open, the app asks Drive every 30 seconds whether another device saved something, and again on every return to the app. The question is one small request; the copy is only downloaded when it changed.
- A device that connects for the first time takes in the copy on Drive, and uploads only if it has something that is not there. Settings says that it is looking, and how many sightings came in.
- On the web Google's session lasts an hour. When it ends while the app stays open, Settings says so. It is renewed when the app is opened again or returned to after a minute, never while a form is open.
- On a touch screen the sky stays a picture. A change of rarity level now shows after about ten drawings instead of thirty, as soon as the page is at rest, and the picture gets finer later. The clouds in it drift many times faster than before, and at night too, where only thick clouds move so that the stars hold still. A thick cloud now covers the stars behind it.
- On the web the journal is migrated without stopping the page (`migrateWithoutBlocking`), with the same table as Drizzle.

## Which edit wins between devices, 2026-12-22

- An edit is stamped with the time of the device, but always later than the edit it replaces (`editedAt`). A device whose clock is behind no longer loses its changes to what another one saved. Two devices that change the same sighting while both are offline are still compared by their clocks.
- The species chosen for an imported name has a time too (`name_mapping.updated_at`, migration 0002) and the newest choice goes to the other devices. Choices made before this have no time, and lose to any newer one.

## A sky that never holds up the page, developer mode, 2026-12-22

- Cause of the lag: a computer first drew the whole scene for every frame and stepped down slowly. Measured on the graphics chip inside a Ryzen 9800X3D (weaker than most laptops): 4 frames a second for 17 s, then 7. Now every device starts with the picture, and the sky keeps 80 frames a second there.
- The next picture is drawn in strips of about 3 ms, one per frame, beside the moving sky (`Sky.parts`). Clouds, rain, birds and lightning no longer wait for it, and it no longer waits for a reader at rest. A change shows a rough picture first (4 rounds of clouds), then the fine one (16). A new picture comes every 90 s instead of every 4 minutes.
- The first visit measures what the whole scene costs (`bj-sky-cost`, kept a week). Below 15 ms the next visits draw it live, camera flight included. The switch waits for the next visit, so that nothing is compiled twice.
- No more than about 80 frames a second, and about 35 on a tablet at rest: more only makes the device hot.
- The light shafts of the cloud library are gone: nearly half the cost of a live frame, and the scene draws sun rays of its own.
- The start no longer stops the page twice for 0.7 s: the land is read back without waiting, and shaders are asked for their variables before the first drawing.
- `parts` uses private members of `@takram/three-clouds` 0.7.6 (pinned) and `postprocessing`: look at `Sky.gather` when updating them.
- Looked at and left alone: `backdrop-filter` and masks on computers. Without them the frame times were the same.
- Ten quick taps on the version at the bottom of Settings switch on developer mode: time, weather, height, live or picture, feather, lightning, and figures. It stays on this device and out of backups.
- Sightings that come in from another device show for 6 seconds on every page except Settings, which has its own line.
- With a year chosen in the journal, a bird keeps its all-time number.

## Heights and sounds, 2026-12-22

- Only exceptional birds are above the clouds, and just above: 2,250 to 2,500 m, where nearly all clouds end below 2,200 m. The other levels share the air under them, up to 1,050 m. Before, uncommon birds were already above the clouds and exceptional ones at the edge of space.
- Sounds are off until switched on in Settings, for that device only, and stay out of backups. Wind, rain, thunder and wings are made from noise in the browser, so there is nothing to download. A tick plays the first 7 seconds of the bird's own recording (its call, else its song), and the message names its author and license.
- The horizon stays where it leaves one third of the screen to the land, at every height: the view tilts down by as much as the horizon sinks.
- More to hear: leaves and a river near the ground, made-up small birds by day (most at dawn and dusk), crickets on dry nights, thin air above the clouds. Every 40 to 90 seconds a bird of the life list calls quietly, from its own recording, with its author and license on screen; at night only owls and nightjars.
- Every action has a short sound of wood, water, paper or air (`scene/src/effects.ts`). On the web one listener hears all clicks, switches and typing; on a phone the controls of `src/ui/touch.tsx` do. New controls come from there, not from react-native. The sounds are made in the scene, so a device without the 3D sky has only the recordings.
- A falling feather can be caught on every page of the web app, not only once the bird list has been open. It always leads to a bird of the reader's own country.
- Vercel does not build on a push (`vercel.json`): its build fails there, and the site is published from this PC with `npm run deploy:web`.

## Editing a sighting, and iOS, 2026-12-22

- A sighting can be edited in full: the bird and the place too. "Edit" is in the message after a bird is added and on the card of a ticked bird. A place is where you are, a known site, or a country; a country has no position, so the old one is dropped.
- iOS sound: the app's own sounds are declared `ambient` (`navigator.audioSession`), so they always heed silent mode and leave music playing. A recording someone starts on a bird page is `playback`, and is heard. Left to itself iOS changed between the two.
- `src/shell/speaker.ts` looks after every AudioContext: it is resumed at each touch and when its state changes, and replaced when it says "running" while its clock stands still. The sky and the bird calls each have one.
- In WebKit bird calls go through Web Audio, by way of `/xc/`: an audio element needs a touch of its own there, and iOS ignores its volume. Only the first 400 kB are read. A call that cannot be heard shows no credit.
- When the browser takes the graphics away, the sky is built again on new canvases, up to five times. Before, sky and sounds were gone until a reload.
- The web app has a manifest and icons, so on the iOS home screen it is an app of its own. Its storage is then separate from Safari's: a journal kept in Safari has to be brought over with a backup.
- `browserslist` is there for the CSS only: without it the build drops `-webkit-backdrop-filter`, which Safari needs before version 18.
- None of the iOS changes has been tried on a real iPhone or iPad yet.
