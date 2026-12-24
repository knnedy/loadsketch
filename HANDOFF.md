# Handoff

Update this file with each commit.

## Now

- **Stages 0, 1 and 2 are done.** The research is in `docs/STATUS.md`.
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

## Stage 2 progress

The structure and its import rules are in `docs/adr/0001-feature-structure.md`.

- [x] ADR for the feature structure
- [x] Diagram types and helpers in `src/lib/topology`
- [x] `diagram`, `run`, `canvas` and `workspace` features
- [x] `share`, `projects` and `auth` features, with thin routes
- [x] Split the run summary and the node and edge inspectors
- [x] Lint rules for import direction, `CLAUDE.md` and `docs/STATUS.md`

The inspector, run summary and canvas were compared in a browser with commit
761ba6a and behave the same. Nothing that needs a database was tested.

## Next

Stage 3, correctness, security and performance. It needs its own approved plan.

- Fix findings 6, 7, 8, 9 and 11 in `docs/STATUS.md`.
- Compare the average-flow engine with a discrete-event one in an ADR. The user
  decides.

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
