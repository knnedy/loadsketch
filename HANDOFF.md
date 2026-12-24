# Handoff

Update this file with each commit.

## Now

- **Stages 0 to 3 are done.** Stage 4 is in progress. The research is in `docs/STATUS.md`.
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
  The user has migrated their database. New changes need new migration files.
- [x] Two tabs no longer overwrite each other (finding 8)
- [x] Run settings are saved and shared (finding 7)
- [x] Runs stay responsive on large diagrams (finding 11)
- [x] Repeated templates land in free space
- [x] ADR comparing simulation approaches (`docs/adr/0002-simulation-approach.md`)
- [x] Latency corrected for components with several workers (option B in ADR 2)

Saving, conflicts, run settings and share links were tested in a browser against a
throwaway Postgres.

## Next

Stage 4, the full UI overhaul. The user asked for a new look and UX, not only tokens.

- [x] `PRODUCT.md`, `DESIGN.md` and new tokens, scoped to `/design`
- [x] First direction (cracks and contour lines) rejected by the user and removed
- [x] Second direction, every component as a small machine, removed as well
- [x] The user wants better node animations and more directions to compare
- [x] Three more concepts (Reservoir, Swarm, Scale model). The user found all of these
  too conceptual: the drawings distracted from the purpose. Removed, see `da9c6fb`
- [x] `/design`: five simple designs (Clean, Meter, Icons, Sidebar, Colour), light and
  dark, on the real engine and React Flow. You can drag, connect, add, delete and
  resize. Share does nothing there. Development only
- [x] The user liked Clean but found it too simple, and no improvement on their app
- [x] Clean plus at `/design`: explains what broke and why, a chart on every card, a
  timeline, the full catalog, undo, groups.
- [x] **The user chose this direction.** Every other design is removed, see `0b46711`.
  They want the whole canvas page sorted out next: groups, notes, summaries and all
- [x] The store places new components, groups and notes where asked. Tidy up now uses
  real card sizes and links that cross groups, so cards no longer overlap
- [x] Components can be dragged out of a group again, and Tidy up keeps notes clear
- [x] The `/design` page is rebuilt around the real diagram store: a frame with tools,
  canvas, results and timeline. It has groups, notes, links with retries and breakers,
  outages with a start and end, templates, find, files, image export and shortcuts
- [x] After the user's review: results and the timeline can be closed, notes are redone
  as paper that grows with its text, and the browser's scrollbars are gone
- [x] Critique with the `impeccable` skill, `228c5d4`. The user found it worse, so the page
  went back to `45cb7cb`
- [x] The page is reordered: left adds, right edits the selection, the bottom tells the run
- [x] Recording a run, what it found and the card sizes moved to `src/lib`
- [ ] Test it with hundreds of components
- [ ] Move the app to the new tokens and components, then `docs/design-system.md`

## Open issues by stage

Every issue found goes in the stage that will fix it. Details are in
`docs/STATUS.md`.

**Stage 4, moving the app to the new design**

- [ ] Playing drops some frames: in a production build with 8 components the slowest 5%
  take 33 ms. Every card and link redraws each second, and `--now` restyles the page
- [ ] New cards are 216 wide and old ones 160, so saved diagrams and templates will be
  cramped. The preview spreads templates by 1.4. Saved ones need Tidy up or a conversion
- [x] Outages are saved with their start and end. Older projects still open, with the
  component down for the whole run
- [ ] Version history, saving templates, share links and cloud saving need the server,
  so the preview doesn't have them
- [ ] Dragging from the library doesn't work on touch screens. Tapping does

- [ ] `docs/design-system.md` is named in `CLAUDE.md` but does not exist
- [ ] Category colours clash with health colours: auth is nearly the critical red,
  databases nearly the warning amber
- [ ] Text sizes and warning colours are written by hand in components instead of
  coming from tokens
- [ ] `theme-toggle.tsx`, `ui/card.tsx`, `ui/separator.tsx` and `ui/sheet.tsx` are
  unused: use or delete each one

**Stage 5, features**

- [ ] Most components have no buffer, so bursts lose nothing and latency stays flat
  until 100% load. Fix first, with realistic component defaults
- [ ] 75 components share 8 presets (finding 5)
- [ ] Latency in retry storms is about 2.5 times too high at p95
- [ ] Cassandra, Fastly, PlanetScale and Hugging Face have no icon: those names do not
  exist in the icon set. These do: `logos:cassandra`, `logos:fastly`,
  `logos:planetscale`, `logos:hugging-face-icon`
- [ ] Two requests at once can pass the snapshot and template limits (low severity)
- [ ] The listed features do not exist yet (finding 12)

**Stage 6, screens and launch**

- [ ] Opening a 500-node diagram freezes the page for about 4 s
- [ ] The homepage is still boilerplate (finding 2)
- [ ] No loading or error pages, `.env.example` or LICENSE
- [ ] Icons load from api.iconify.design at runtime, so they arrive late and depend on
  a third party. Bundle them
- [ ] No security headers in `next.config.ts`
- [ ] No component, server action or browser tests. Creating snapshots, saving
  templates and turning on sharing were never tested in a browser
- [ ] CI has not run on GitHub, because the branch is not pushed

**Very last**

- [ ] Password reset and email verification (finding 4)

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
