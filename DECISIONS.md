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

- Score 0–100 per sighting, computed offline in the pipeline: 50% regional scarcity (GBIF occurrence share in the country/region), 30% local occurrence status (breeder / migrant / winterer / vagrant), 20% IUCN category.
- A species ranks by its rarest sighting. The "why" line names the dominant factor.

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
