# Handoff

Update this file with each commit.

## Now

- **Stages 0 to 6 are done.** The launch, `surgescape.kennedymwendwa.com`, waits. After comparing the app
  with others on 2026-12-28, six new stages come first, listed under "The new stages".
- Branch: `main`. The rebuild was merged on 2026-12-31. `main` on GitHub was rewritten once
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
  Until launch there is only ever this one file and one snapshot: a change makes them again, and the
  user empties their database and migrates. After launch, changes need new files.
- [x] Two tabs no longer overwrite each other (finding 8)
- [x] Run settings are saved and shared (finding 7)
- [x] Runs stay responsive on large diagrams (finding 11)
- [x] Repeated templates land in free space
- [x] ADR comparing simulation approaches (`docs/adr/0002-simulation-approach.md`)
- [x] Latency corrected for components with several workers (option B in ADR 2)

Saving, conflicts, run settings and share links were tested in a browser against a
throwaway Postgres.

## Stage 4 progress

The user asked for a new look and UX, not only tokens. `DESIGN.md` has the result and what
was learned from the directions they turned down (`da9c6fb`, `0b46711`, `228c5d4`).

- [x] The user chose "Clean plus" and it was worked out on a preview page at `/design`
- [x] The page is reordered: left adds, right edits the selection, the bottom tells the run
- [x] Recording a run, what it found and the card sizes moved to `src/lib`
- [x] The workspace and shared diagrams use the design, and `/design` is gone. The run
  opening no longer moves the tools on the left, and Find moved to the zoom bar
- [x] The engine runs in a Web Worker
- [x] Tested with 500 components, see `docs/STATUS.md`
- [x] `docs/design-system.md`

- [x] After the user's review: a project opens as a design, and runs only on request.
  Export has its own button, and undo and redo sit with the tools. Component types on the
  sidebar were tried and rejected as crowded. Cards are smaller and never open enlarged
- [x] The sidebar and the run panel are gone. One bar floats at the bottom, as in the
  original app, and turns into the player. The results are a card that closes

Editing, files, templates, history, saving, conflicts between tabs, outages and share links
were tested in a browser against a throwaway Postgres.

## Next

Agreed with the user, in this order:

1. ~~Components~~ Done: 193, each with a logo that ships with the app, a type and other
   words to search for. Typing a name that isn't there offers to add it as your own
2. ~~Templates~~ Done: 12 (`src/lib/catalog/template-list.ts`). `template-notes.test.ts`
   runs each one and checks the main claims in its note
3. ~~The other pages~~ Done: projects, sign-in, sign-up, home, empty, loading, error and
   not found. What the page is for leads it. The logo always leads home, and the home page says
   who is signed in
4. Stage 5, features. The plan is approved: A, then B, then choose C with the user

## Stage 5 progress

**Part A, no account needed**

- [x] `/design` is the whole workspace with one design kept in the browser
  (`src/lib/draft.ts`). Autosave works with both places (`autosave/place.ts`)
- [x] "Start designing" and "Use this system" open it. Replacing work asks first
- [x] Signing in moves the design to the account. It has its own id, so a repeat makes no
  second project, and the browser's copy goes only once the account has it

**Part B, realistic components**

- [x] Queues keep what their readers can't take (`src/lib/simulation/handover.ts`, ADR 2). A full
  queue names the worker behind it, and the fix grows or brings back that worker
- [x] Response times cover answered requests only, and an instant refusal no longer counts
  as a full wait. Retry storms are within 20% of the reference (`outcome.ts`, ADR 2)
- [x] Every component has its own defaults (`src/lib/simulation/profiles.ts`, ADR 3): 50
  published by the maker with a link, the rest our estimates. Servers keep 511 waiting
- [x] The settings say where the numbers come from. The templates and the home page demo use
  the new numbers, and a test checks that they lose nothing at first and one fix is enough

**Part C, new features.** Slow or cut links were dropped: taking down or slowing the next
component shows the same. Design what people see first, then build.

- [x] Anyone with a share link can make their own copy, with the traffic and outages on
  their screen. It says nothing about the original or its owner (`copy-button.tsx`)
- [x] After any change, the results say what changed and show Before and Now (`changes.ts`).
  Before is the run just before those changes, or the last one before Stop. A change to the
  design is never mixed with one to the traffic or outages. No button, and nothing is saved
- [x] Servers and workers can add and remove copies by themselves, with the timing Kubernetes
  uses (`autoscale.ts`, ADR 4). Off by default, and on in the Chat app template
- [x] "Find its limit" raises the traffic until something is full, and lists what runs out
  first, second and third (`limits.ts`, ADR 5). "Make room for more" enlarges the first

**After Stage 5:** petrol replaced blue, the greys lean the same way, and the user approved the colours.
The logo is two cards and the link between them, chosen by the user on 2026-12-29 ("good for now"). The same drawing
is in `src/components/brand.tsx`, `src/app/icon.svg`, `favicon.ico`, `apple-icon.png` and `opengraph-image.png`.

The settings of a component and of a link were redesigned (`src/features/workspace/settings`): what it can
take and its copies lead, connections can be followed, and a link is drawn between its two ends.
Adding a component is now a grid of logos by kind (`component-picker.tsx`, `src/lib/catalog/start.ts`),
templates show their picture, and the bar at the bottom has words.
Export is a dialog with a preview, themes, sizes and "Copy image" (`src/features/canvas/export`), also on shared links. Files are
named after the project. Copying still has to be tried in Firefox and Safari, like saving.
Share, version history, save as a template, copy, rename and delete are one kind of window now
(`src/components/window.tsx`). Version history says what going back would change
(`src/lib/topology/compare.ts`), and a person's own templates have pictures too.
Search moved to the tools at the bottom. The full results lead with the slowest step and why it is slow
(`src/lib/simulation/slowness.ts`). "Lost" used to leave out requests that failed because of an error
rate, so 98% answered could stand beside 0 lost. It now counts every request without an answer.
Traffic is chosen from four drawings of its shape, and going to steady and back keeps the size.
The shortcuts window listed the arrow keys, but they did nothing until the timeline had the focus. Now they work.
A group's settings say what each component inside can take, and in a run which one to look at
(`src/lib/simulation/group.ts`). Its colours are only on the bar above it, while designing. Taking a
component out moves it off the group as well (`spotOutside`).
The top bar has the name and whether it is saved as one block, and Run as its only solid button. On a
phone, signing in is in the project menu. In a run the view fits between the results and the settings
(`fitBetween` in `diagram-actions.tsx`), unless cards would get smaller than 55%.
The theme follows the device, with one button between light and dark (`src/components/theme-button.tsx`).
Sign-in and sign-up are one centred column on soft folds, with no diagram (`src/app/(auth)/layout.tsx`).
Notes and groups share ten colours and eight for text (`src/lib/catalog/colors.ts`, `colour-picker.tsx`). `color` is still a
hex in what is saved, so older designs open as they were, and `ink` is only there when it was chosen.
On a phone a design opens at 64% from its first component (`startView` in `src/lib/fit-view.ts`), with "See all"
beside it (`view-switch.tsx`). Settings are a sheet to swipe (`sheet.tsx`), and `revealAbove` keeps what was tapped above it.
Templates open as a list beside one large picture, with your own in the same list (`template-picker.tsx`).
In a run, cards say "24ms slowest 1%" instead of their type and a p99 that was cut off.

Copying is in `src/lib/topology/copy.ts` and `src/features/diagram/clipboard.ts`. It is the text of a design file, so
it is checked like one. With Alt, `use-drag.ts` moves a copy where React Flow believes it drags the original.
Lining up is in `src/lib/topology/arrange.ts`.

The app is called Surgescape, chosen on 2026-12-31. It was Loadsketch for three days, until we found another open-source
system design simulator with that name. The database keeps its name. Settings and designs saved in a browser under the
three old names move over (`src/lib/local-settings.ts`). Trademarks haven't been checked.

**Next:** stage 2 is finished. In stage 3, "Break it and fix it", step 17 is done: "Break it" loses a copy, slows a component down or takes it down (`use-break.tsx`, `slow.ts`). Step 18 is done too: a full database gets a list of ways out (`remedies.ts`, `use-fix.tsx`). Step 19 is done: `/numbers` says how the numbers are made (`src/features/numbers`). Stage 3 ends here. The user has no people to try it, so that part of the plan is dropped, and stage 4, "A reason to come back", has an approved plan: first what a walk through the app found (steps 20 and 21), then goals (22 and 23). Challenges (24 to 26) were dropped, because a game doesn't fit a tool for real designs. Step 20 is done: a design that no traffic gets into isn't a run (`sendersIn` and `untestedIn` in `graph.ts`), clients that aren't linked no longer count as answered, and the results offer the missing client or link (`entry.ts`). Step 21 is done: a new component follows the last one added when nothing is selected (`followed.ts`), and undo takes back that link first; a run on a phone shows the whole design when it can be read; a new cache goes between a database and what calls it without crossed links (`placeBefore`). Goals were built and taken out again: on the examples they said nothing the results don't say. What stays is the fix they led to, for the wait at a busy component (ADR 2). In their place "Speed" suggests not waiting for a slow service (`carry-on.ts`, `use-carry-on.ts`). Stage 5 was sharing without an account (steps 24 and 25). Monthly prices (26 to 29) were tried on the 12 examples and dropped: only 2 could show a complete total, because 72 of 193 components are paid by things a design doesn't know, like file sizes. Step 24 is done: a whole design packs into the part of a link after the "#" (`src/lib/design-link.ts`), and nothing is stored on a server. Step 25 is done: "Share" gives a visitor that link (`link-share.tsx`), and `/share` opens it (`link-viewer.tsx`). Stage 5 is finished. Stage 6 is to finish the app and launch later: the user first sets up kennedymwendwa.com and an email address of their own, so nothing may need an outside service yet. Steps 26 to 28 are done: `/settings` (`account-settings.tsx`, `account-rows.tsx`), confirming an email and choosing a new password (`src/server/email.ts`), Google, and new sign-in pages (`strands.tsx`). `src/server/services.ts` says which outside services have keys; without them emails are printed in the terminal while developing. The browser tests have a mailbox of their own (`e2e/mailbox.mjs`). Google itself was never reached, so try it when the keys exist. Step 29 is done: `/privacy` says what is kept, where and how to delete it. Change it when what is kept changes, or who else is involved: it already names Vercel, Neon, Resend and Google, for the launch. Google's profile picture is not kept. A template can now replace the design or go beside it, and a run tests one design at a time (`src/lib/topology/designs.ts`, `use-designs.ts`, `design-switch.tsx`). Clients and notes carry a small `design` number when something with its own client is put beside a design; what is linked is one design, and everything without a number is one too. So a canvas that already held two templates still runs as one. The engine only gets what is tested. Part A of stage 6 ends here. Step 30 is done: "This looks wrong" in the results (`report.tsx`, `src/lib/report.ts`) opens a new GitHub issue with everything filled in, and the design goes along as a link only when the person attaches it. GitHub fails on addresses past about 6,000 characters, and shows an error to visitors when an address sets labels, so it sets none. Full checks run once before a push, not before each commit. Step 31 is done: README with a GIF of a run and four pictures (light and dark), `CONTRIBUTING.md` and `docs/STATUS.md`. Step 32 is done: a walk through every page at 1440, 1280, 390 and 360 pixels, in light and dark, with measured contrast, cut-off text and touch sizes. Step 33 is done: pull request 1 is merged into `main`, and all checks pass on GitHub. Stage 6 is finished. The launch is next, and waits for the user: the resume site, an email address of their own, keys and hosting. The open results are three views, "Result", "Speed" and "What happened" (`result-card.tsx`, `moments.tsx`, `timeline.ts`), because one long list had taken in every new feature. "Made by" on the home page leads to GitHub until kennedymwendwa.com is up. The user has migrated their own database to `0000_init`. Stage 7, "Numbers to trust, and retry storms", comes before the launch, because it needs nothing from outside. Step 34 is done: a request that missed a cache misses it again when it is tried again (`again.ts`, ADR 2), so retries no longer hide a full database. Step 35 is done: when retries keep a component overloaded after a spike, slowdown or outage has passed, the results lead with that (`lasting.ts`, shown by `answer.tsx` and `timeline.ts`). Step 36 is done: a link can limit its retries ("Extra calls at most", `retryLimit`), and "Ways to fix it" offers a limit or no retries when retries keep something overloaded, with the second it recovers by (`fewer-retries.ts`, ADR 2). Step 37 is done: the template "Retry storm" holds two designs (`beside` in `templates.ts`), the same shop with and without a limit on retries. Its second suggestion runs both together. That ends stage 7. No AI features.

## The new stages

1. **The UI of the whole app**
   - [x] Tokens: one set of text sizes, corners and shadows, a clearer dark theme, fields that can be seen
   - [x] Run keeps the design large
   - [x] Cards that can be read from further away
   - [x] The break is the big moment, and so is the fix
   - [x] Traffic that can be dragged in the run bar
   - [x] One suggestion at a time, instead of tasks in a note
   - [x] From the home page to the canvas with the same design
   - [x] Copy and paste, and the other basics of a canvas
   - [x] Every other page and window
     - [x] Home, with the new logo
     - [x] Projects, in the same style and width as home, with the examples as they were
     - [x] Error and "not found" screens. The windows of the canvas stay as they are, which the user chose, apart from Share
2. **An engine people can trust** (done): response times behind a cache, slow calls that hold a server, limits on
   requests at once, health checks, caches that fail and refill, copies that behave like real ones
3. **Break it and fix it:** more ways to fail, better fixes, a page on how the numbers are made
4. **A reason to come back:** goals, then challenges
5. **Share and plan real systems:** sharing without an account, monthly cost, draw.io files
6. **Launch:** what is left of the old Stage 6 below, and password reset

The AI chat is off the list for now. Each step is shown to the user before it is committed.

## Open issues by stage

Every issue found goes in the stage that will fix it. Details are in
`docs/STATUS.md`.

**New stage 2, an engine people can trust** (all measured)

- [x] A slow database doesn't slow the service that calls it, and callers never give up (ADR 2)
- [x] Four templates had a line that kept growing. A test now watches for that
- [x] A load balancer keeps sending to a server that is down, so half of the requests fail
- [x] With its cache down a service answers nothing, and the cache comes back full
- [x] A cache shows a longer slowest 1% than the database behind it. Fast and slow answers are
  now followed separately (ADR 2)
- [x] Three calls at the same time showed 75 ms where they take 163
- [x] Copies of a database multiply everything it can do, also for SQLite. Taking a component
  down takes all its copies
- [x] Lambda at 5 s a call still takes 5,000/s, where its limit allows 200/s
- [x] "Find its limit" left out the time a server waits for what it calls
- [x] A long name broke in the middle of a word on the small card of a client ("Customer-s")
- [x] Any number of Kafka workers helps, also more than there are partitions
- [x] "Find its limit" said less than a run seemed to take where a queue is in between. The run was
  wrong: messages were piling up. Both now agree within 7% for all 12 templates
- [x] "Everything keeps up" was said while messages piled up (`src/lib/simulation/verdict.ts`)
- [x] A server in front of a full database swung between too much and too little (ADR 2)
- [x] "Find the right size" only raised the limit of a database, without saying what to buy (stage 3)
- [x] "Make room for more" only raised the limit of a database. It gives the same choices now (`roomToTry` in `limits.ts`)

**New stage 4, a reason to come back**

- [x] When an outside service is slow (M-Pesa, Claude, Stripe), nothing said what to do about it (`carry-on.ts`)
- [x] A call that failed after a hand-off wasn't counted as lost, so the results said "Lost 0" (ADR 2)

**Stage 7, numbers to trust**

- [x] Retries found what the cache didn't have the first time, so the Web app at double traffic said 100% instead of 74% (ADR 2)
- [x] The slowest times behind a full line of 20 places or fewer were twice too long (ADR 2)
- [x] Waits stopped growing at 95% busy, so a server right at its limit seemed 5 to 16 times faster than it is (ADR 2)
- [x] Each second showed only its last tick, which could miss every wave of retries: 60 a second instead of 120 (ADR 2)
- [ ] One small burst can push a server at 90% of its limit into a retry storm. Averages don't show that
- [ ] With retries on every link, 500 components take 25 s instead of 17, and 47 instead of 19 when many calls are optional.
  Counting every tick adds up to 30% to that

**Old stage 5, features**

- [x] A message whose worker fails is put back in the queue and tried again (ADR 2)
- [x] Two requests at once could pass the snapshot and template limits. Saving one now locks
  the project or the account while it counts
- [x] Finding the right size took about 18 s with 500 components, now under 2 s. It runs only
  the part of the design that matters (`src/lib/simulation/relevant.ts`)
- [x] Saving a large diagram as an image froze the page. It is now drawn by our own code
- [x] Projects saved before Stage 4 looked cramped, because their distances were made for
  smaller cards. They get more room when they open (`src/lib/topology/card-size.ts`)
- [x] Tidy up made designs look worse: arrows disappeared inside groups, straight links got kinks
  and lines ran through groups. It is now our own layout on the grid the templates use
  (`src/lib/topology/tidy`), and `elkjs` is gone
- [x] The listed features (finding 12): autoscaling, comparing runs, the capacity report and
  copying a shared design are built. Cost, replicas and shards, latency targets and guided
  scenarios are ideas for after launch

**Old stage 6, screens and launch**

- [x] Opening a diagram with 500 components takes about 2 s. It was measured: the browser lays out hundreds of
  cards twice, first at full size. No small fix, and 500 is the most there can be, so it stays
- [x] Dragging from the library doesn't work on touch screens and won't: tapping adds, and the hint about
  dragging isn't shown on phones
- [x] The text sizes that are used in many places are tokens (`text-tiny`, `text-ui`, `text-lead`, `text-title`).
  Pictures of the pages before and after are the same
- [x] README with screenshots, `.env.example` and an MIT license
- [x] A missing project answered 200 instead of 404. Its layout now checks before the loading
  screen is sent
- [x] Security headers in `next.config.ts`. Inline scripts are allowed, because forbidding them would
  make every page wait for the server
- [x] Saving and copying an image works in Chromium, Firefox and WebKit. WebKit drew shadows as grey
  blocks, so pictures made there have none. Real Safari still has to be tried
- [x] A sign-in form sent before the page was ready put the password in the address, and the cursor
  jumped back to the first field once it was
- [x] Saved links had an empty arrowhead, which React Flow warned about. Links draw their own arrows, so
  arrowheads are gone from what is saved
- [x] A long link label hid behind the cards when they are close. It wraps to the space between them
- [x] Browser tests in `e2e/`, run with `pnpm test:browser`. They need `E2E_DATABASE_URL`, an empty
  database made for tests, and a build. All run in Chromium, and those marked `everywhere` also in
  Firefox and WebKit, on GitHub
- [x] Titles, descriptions, preview picture, sitemap and robots. What they say is in `src/lib/site.ts`
- [x] The first CI run on GitHub found mistakes in the tests, and one in the app: the view didn't always
  come back when settings opened while it was moving (`glide` in `diagram-actions.tsx`). A slow
  phone could also open a design too small to read (`OpenSmall` in `view-switch.tsx`)
- [x] One slow test of the limits has its own time limit of 90 seconds
- [x] The database connection is set up for many short-lived servers (`src/server/db/index.ts`)
- [x] Sign-in attempts were counted in memory, so each server on Vercel would count alone. They are in
  the database now (`rate_limits`)

**Very last**

- [x] Password reset and email verification (finding 4), sent for real once the keys exist

## Decisions

- `postgres` stays on 3 until Drizzle confirms support for version 4.
- TypeScript stays on 5, the version Next.js 16.5.3 ships with.
- Finished features may be improved, not only the unfinished ones.

- Tickets live in public GitHub Issues. The license is MIT.
- The database is hosted at Neon: the pooled address for the app, the direct one for migrations.

## Open questions

- None right now.
