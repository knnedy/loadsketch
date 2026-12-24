# Handoff

Update this file with each commit.

## Now

- **Stages 0, 1 and 2 are done, Stage 3 is in progress.** The research is in
  `docs/STATUS.md`.
- Branch: `rebuild/foundation`, not pushed yet. `main` on GitHub was rewritten once
  on 2026-12-24 to remove an AI co-author line; its files did not change.
- Typecheck, lint, tests and build all pass.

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

## Stage 3 progress

- [x] Strict input checks: only known fields are stored, text is limited (finding 9)
- [x] Saves that can't succeed stop and say why
- [x] Diagrams with loops can run (finding 6)
- [x] `version` and `run_settings` on `topologies`. All migrations are now one file,
  `0000_init`, which needs an empty database.
  **The user runs it themselves: `pnpm exec drizzle-kit migrate`.** Not confirmed yet.
- [ ] Two tabs no longer overwrite each other (finding 8)
- [ ] Run settings are saved and shared (finding 7)
- [ ] Runs stay responsive on large diagrams (finding 11)
- [ ] Repeated templates land in free space
- [ ] ADR comparing simulation approaches, for the user to decide

## Next

The next unticked step above.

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
