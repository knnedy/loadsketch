# Handoff

Update this file with each commit.

## Now

- **Stages 0 and 1 are done.** The research is in `docs/STATUS.md`.
- Branch: `rebuild/foundation`, not pushed yet. `main` on GitHub was rewritten once
  on 2026-12-24 to remove an AI co-author line; its files did not change.
- Typecheck, lint, tests (386) and build all pass.

## Stage 1 progress

- [x] `typecheck` and `test` scripts, pinned pnpm version
- [x] Import `cn` from `src/lib/utils` and drop the `cn` package
- [x] Move `shadcn` to dev dependencies
- [x] Keep saved browser settings when the `loadscape:` keys change
- [x] Rename Loadscape to Faultscape everywhere except the database
- [x] Replace the boilerplate README
- [x] CI workflow (not run on GitHub until the branch is pushed)
- [x] Move to `@xyflow/react` 13

## Next

Stage 2, architecture and file tree. It needs its own approved plan first.

- `src/server`, `src/components`, `src/lib` and the share page import from
  `src/app/projects/[id]`. Shared code has to move out of the route folder.
- `src/server/db/schema.ts` depends on those types, so move the types first.

## Decisions

- Password reset and email verification come last, after Stage 6.
- `html-to-image` stays at 1.11.11. Newer versions have bugs with React Flow.
- `postgres` stays on 3 until Drizzle confirms support for version 4.
- TypeScript stays on 5, the version Next.js 16.5.3 ships with.
- Finished features may be improved, not only the unfinished ones.

## Open questions

- Should tickets live in public GitHub Issues or in local markdown?
- `/grill-with-docs` needs the `grilling` and `domain-modeling` skills, which are
  not in `.claude/skills`.
