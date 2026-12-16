# Bird Journal

Read `AGENTS.md` (Expo rules), `docs/ARCHITECTURE.md` and `DECISIONS.md` before changing code.

- Stack: Expo SDK 58, TypeScript strict (no `any`), Expo Router, expo-sqlite + Drizzle, i18next (French default, English second).
- Layout: routes only in `src/app`; features in `src/features/<name>`; pure domain logic in `src/domain` (unit-tested); UI kit in `src/ui`. Import with `@/…`.
- Pipeline: `data-pipeline/` (Node + tsx, ESM, `.ts` import extensions). Stages in `src/stages`, pure parsers in `src/lib` with Jest tests. Run `npm run pipeline -- <stage>`.
- Data rules: never invent facts; show "Not available". Never copy field-guide content. Every text, image and recording carries source, author and license. AI images always show the "AI illustration" badge.
- Web: `public/sw.js` provides cross-origin isolation and caching; bump its cache version when its logic changes. Platform files use `.web.ts`.
- Keys only in `data-pipeline/.env`; never in code, commits or the app.
- Before committing: `npm run lint && npm run format:check && npm run typecheck && npm test`. Conventional commits.
- Log minor decisions in `DECISIONS.md`.
