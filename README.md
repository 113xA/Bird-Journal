# Bird Journal

A life list for birders, on Android and iOS. Log a sighting in three taps, browse species
profiles built from open data, and track your progress place by place. French first, English
second. Local-first: your journal never leaves the phone unless you export it.

Built with Expo (SDK 58), TypeScript, Expo Router and SQLite (Drizzle).

## Setup

Requirements: Node 24 or later (the data pipeline uses Node's built-in `node:sqlite`), npm.

```sh
npm install
npm run pipeline      # builds assets/data/reference.db (see below)
npm start             # Expo dev server
```

Checks, as run in CI:

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
```

## API keys and contact

Keys live only in `data-pipeline/.env` (gitignored). The pipeline uses them at build time; they
never ship in the app.

| Variable         | Used for                                                       | Required                       |
| ---------------- | -------------------------------------------------------------- | ------------------------------ |
| `CONTACT_EMAIL`  | Contact in the pipeline's User-Agent, which Wikimedia asks for | Yes, for Wikipedia and Commons |
| `XENO_CANTO_KEY` | xeno-canto API v3, for bird sound recordings                   | For the voice stage            |

```sh
# data-pipeline/.env
CONTACT_EMAIL=you@example.org
XENO_CANTO_KEY=...
```

## Data pipeline

`data-pipeline/` builds the read-only reference database the app bundles. Each stage is
scripted and re-runnable. Every HTTP response is cached in `data-pipeline/cache/` (gitignored),
so a rebuild from cache takes under a minute. A cold build takes several hours, mostly
waiting on Wikipedia (about 19,000 articles) and iNaturalist.

Run a stage alone only if the later ones do not depend on it: `regions` needs `gbif` after it,
and `media` clears every photo, so run `photos` after it.

```sh
npm run pipeline              # all stages, in order
npm run pipeline -- gbif wiki # selected stages
```

| Stage      | Source                                                            | Output                                                             |
| ---------- | ----------------------------------------------------------------- | ------------------------------------------------------------------ |
| `taxonomy` | AviList v2026 (CC BY 4.0); French names from IOC 15.2 (CC BY 3.0) | Species, subspecies, search terms, IUCN category, range text       |
| `regions`  | Natural Earth (public domain)                                     | Continents, countries, admin regions and their shapes              |
| `wikidata` | Wikidata (CC0)                                                    | Commons image, eBird/GBIF/xeno-canto ids, Wikipedia titles         |
| `gbif`     | GBIF occurrence counts since 2000                                 | Species per region, scarcity, monthly presence, WP status          |
| `traits`   | AVONET (CC BY 4.0), Amniote life-history database (CC0)           | Mass, habitat, diet, clutch size, incubation, longevity            |
| `wiki`     | French and English Wikipedia (CC BY-SA 4.0)                       | Profile sections, each linked to the article version used          |
| `media`    | Wikimedia Commons (free license per file)                         | Hero image with author and license; WP thumbnails                  |
| `photos`   | iNaturalist (license per photo, about half non-commercial)        | Hero photo for species Commons has none for                        |
| `voice`    | xeno-canto (license per recording, mostly CC BY-NC-SA)            | Best song and call per WP species, streamed, recordist and license |
| `build`    | All of the above                                                  | `assets/data/reference.db` (gitignored)                            |

Two source files cannot be downloaded by script. Save them by hand in `data-pipeline/manual/`:

- `AviList-v2026-20Oct2026-extended-version.xlsx`, from https://www.avilist.org/checklist/v2026/
- `Multiling IOC 15.2.xlsx`, from https://www.worldbirdnames.org/

The pipeline never invents facts: missing data stays empty and the app shows "Not available".
It never copies field-guide text, plates or maps. It records the source and license of every
text, image and recording.

## Web app (iPhone)

The same code runs as a web app, for iPhone users without the App Store.

```sh
npm run pipeline -- build      # also writes public/data/ (not in git) and the core DB
npm run scene:build            # writes public/scene/ (not in git): the 3D sky
npx expo start --web           # dev server on http://localhost:8081
npx expo export -p web         # production build in dist/
```

- The main page is the list of all birds (`src/features/birds`). The 3D sky lives in `scene/`,
  its own npm package (three.js), so the phone app never ships it. The page loads
  `/scene/scene.js` after the list is usable, and only on wide screens with a mouse. Elsewhere,
  or without WebGL, a painted sky shows instead. `src/shell` keeps that sky, the glass windows and
  the navigation above all pages.

- The web SQLite engine needs a cross-origin isolated page. `public/sw.js` (a service worker)
  adds the headers, caches versioned `/data/` files and keeps an offline copy of the app. The
  page reloads once on the first visit while the worker takes over.
- Deploy: `npm run deploy:web` (after `npx vercel login` and `npx vercel link` once). It exports
  the web app, writes Vercel's prebuilt output with `scripts/vercel-output.ts` (headers, xeno-canto
  proxy, SPA fallback), then uploads it. `public/data/` comes from the pipeline, so Vercel cannot
  build it from git. It first runs `npm run maps:fetch`, which copies the offline world basemap,
  fonts and sprites from the maps site into `public/maps/` (not in git). Live:
  https://bird-journal-chi.vercel.app
- Offline maps: data and packs live in the public repo
  https://github.com/113xA/Bird-Journal-Maps (GitHub Pages). Add a pack there with
  `scripts/build_pack.py`. Open the map with `?offline` to check the offline style while online.
- Browsers can clear site data. The app asks for persistent storage and reminds you to export
  a backup (Settings).

## Android app

Builds run on Expo's servers (EAS). You need a free Expo account.

```sh
npx eas-cli login
npx eas-cli build -p android --profile preview       # installable APK
npx eas-cli build -p android --profile development   # dev client for `npx expo start`
```

`.easignore` uploads the gitignored `assets/data/reference.db`, so run the pipeline first.
The Android app shows the full list of birds without the 3D sky (milestone 11 decides how the
scene runs there).

End-to-end flows live in `.maestro/` (Maestro, run on a device or emulator; not run in CI).

## Backup

Settings > Backup exports the whole journal as a ZIP file (`journal.json` inside) through the
share sheet or a browser download. Importing a file adds what is missing and deletes nothing;
for the same sighting, the newest edit wins.

## Import and export

Settings > Import and export. eBird ("Download my data") and Faune-France (.txt export) files are
recognised; for any other CSV the app asks which column is which. Code: `src/domain/exchange` (pure,
tested) and `src/features/exchange`. Put personal exports for testing in `data-pipeline/manual/`
(`*.csv` and `*.txt` there are ignored by git).

## Docs

- `docs/PLAN_V2.md`: the current plan (the list of all birds, the sky, rarity).
- `docs/DESIGN.md`: the design plan; its look is being replaced screen by screen.
- `docs/ARCHITECTURE.md`: folders, database schemas, domain rules.
- `DECISIONS.md`: product and technical decisions, with dates.
- `docs/MILESTONES.md`: what each milestone delivered and what is left.
