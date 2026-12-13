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
so a rebuild from cache takes under a minute. A cold build takes about 30 minutes, mostly
waiting on Wikidata, Wikipedia and Commons.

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
| `voice`    | xeno-canto (license per recording, mostly CC BY-NC-SA)            | Best song and call per WP species, streamed, recordist and license |
| `build`    | All of the above                                                  | `assets/data/reference.db` (gitignored)                            |

Two source files cannot be downloaded by script. Save them by hand in `data-pipeline/manual/`:

- `AviList-v2026-20Oct2026-extended-version.xlsx`, from https://www.avilist.org/checklist/v2026/
- `Multiling IOC 15.2.xlsx`, from https://www.worldbirdnames.org/

The pipeline never invents facts: missing data stays empty and the app shows "Not available".
It never copies field-guide text, plates or maps. It records the source and license of every
text, image and recording.

## Docs

- `docs/DESIGN.md`: the design plan.
- `docs/ARCHITECTURE.md`: folders, database schemas, domain rules.
- `DECISIONS.md`: product and technical decisions, with dates.
