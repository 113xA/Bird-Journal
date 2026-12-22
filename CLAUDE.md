# Bird Journal

Read `AGENTS.md` (Expo rules), `docs/ARCHITECTURE.md` and `DECISIONS.md` before changing code.

- Stack: Expo SDK 58, TypeScript strict (no `any`), Expo Router, expo-sqlite + Drizzle, i18next (French default, English second).
- Layout: routes only in `src/app`; features in `src/features/<name>`; pure domain logic in `src/domain` (unit-tested); UI kit in `src/ui`. Import with `@/…`. The main tab is the list of all birds (`src/features/birds`); the journal is at `/journal`. On the web, sky, glass and navigation are in `src/shell`; build screens with `Page` (`src/ui/Page`), rows with `SpeciesRow`.
- `scene/`: the 3D sky, its own npm package (three.js; the Android app shows it from the website in a web view). `npm run scene:build` writes `public/scene/` (not in git); `npm run deploy:web` runs it.
- Flows: `.maestro/` (Maestro, run by hand on a device).
- Pipeline: `data-pipeline/` (Node + tsx, ESM, `.ts` import extensions). Stages in `src/stages`, pure parsers in `src/lib` with Jest tests. Run `npm run pipeline -- <stage>`.
- Stage order: taxonomy, regions, wikidata, gbif, traits, wiki, media, photos, voice, build. `regions` needs `gbif` then `build` after it; `media` clears every photo, so run `photos` (iNaturalist) after it.
- HTTP responses are cached in `data-pipeline/cache/http`: rebuild from cache is quick, a cold build takes several hours.
- Data rules: never invent facts; show "Not available". Never copy field-guide content. Every text, image and recording carries source, author and license. No AI illustrations: a species without a photo shows a placeholder.
- Backup ZIP: `journal.json` plus personal photos as files (`photos/<id>.jpg`).
- `expo-image-picker` and `expo-image-manipulator` are native modules: changes to them need a new APK.
- Web: `public/sw.js` provides cross-origin isolation and caching; bump its cache version when its logic changes. Platform files use `.web.ts`.
- Keys only in `data-pipeline/.env`; never in code, commits or the app.
- Before committing: `npm run lint && npm run format:check && npm run typecheck && npm test` (typecheck also covers `data-pipeline/` and `scene/`). Conventional commits.
- Log minor decisions in `DECISIONS.md`.
