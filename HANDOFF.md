# Handoff

Update this file with each commit.

## Now

- **Stage 0 is done.** The research is in `docs/STATUS.md`.
- Branch: `rebuild/foundation`, not pushed yet. `main` on GitHub was rewritten once
  on 2026-12-24 to remove an AI co-author line; its files did not change.
- Typecheck, lint, tests (381) and build all pass.

## Next

Stage 1, rename and foundations. It needs its own approved plan first:

- Rename Loadscape to Faultscape everywhere except the database. Keep saved
  browser preferences when the `loadscape:` keys change.
- Finish finding 10: move `shadcn` out of production dependencies, and import
  `cn` from `src/lib/utils`.
- Add `typecheck` and `test` scripts and a CI workflow.
- Decide on `@xyflow/react` 13 and `postgres` 4.

## Decisions

- Password reset and email verification come last, after Stage 6.
- `html-to-image` stays at 1.11.11. Newer versions have bugs with React Flow.
- TypeScript stays on 5, the version Next.js 16.5.3 ships with.
- Finished features may be improved, not only the unfinished ones.

## Open questions

- Should tickets live in public GitHub Issues or in local markdown?
- `/grill-with-docs` needs the `grilling` and `domain-modeling` skills, which are
  not in `.claude/skills`.
