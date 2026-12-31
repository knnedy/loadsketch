# Project status

Written on 2026-12-24, last updated on 2026-12-30. Every planned feature is built and tested. What is
left before launch is hosting, a sending address for emails, and keys for Google sign-in.

Code is grouped by feature, see `docs/adr/0001-feature-structure.md`.

## Where the project is

- **Finished:** the canvas on desktop and phone, runs with their results, breaking and fixing,
  finding the limit, comparing runs, templates, export, sharing with and without an account,
  projects, earlier versions, account settings and the privacy page.
- **Built, but never tried for real:** emails through Resend and signing in with Google. The browser
  tests use a stand-in for both.
- **Tried and dropped:** monthly prices, because only 2 of the 12 examples could show a complete total,
  and goals, because they said nothing the results don't say.

Finished features are not frozen. Each one is reviewed and improved when its
stage comes up.

## How it works

- **Engine** (`src/lib/simulation`): a pure function moves average flow through
  the diagram in 0.1 s ticks. It covers queues, retries, breakers, rate limits,
  timeouts and killed nodes. Latency percentiles are estimates, not measurements.
- **Runs:** nothing runs until someone presses Run. Then each change records a new five-minute run in a Web Worker
  (`src/features/run/recorder`), and the page plays it back. A newer change drops
  the recording before it.
- **Stores:** the topology store holds the diagram with 50 undo steps. The run store
  holds the recording. Only the traffic and the outages are saved.
- **Autosave:** waits 1 s after an edit, sends the whole diagram, and retries
  network failures every 5 s.
- **Without an account:** `/design` keeps one design in the browser (`src/lib/draft.ts`),
  checked like any other input when it is read. Signing in makes it a project.
- **Sharing:** with an account, a random 43-character token shows the live diagram read-only.
  Without one, the whole design is in the part of the link after the "#", which browsers never
  send to a server. Viewers can run it in their own tab and make their own copy.
- **Several designs on one canvas:** a run tests one at a time (`src/lib/topology/designs.ts`).
- **Reports:** "This looks wrong" opens a filled-in GitHub issue (`src/lib/report.ts`). The app sends nothing itself.
- **Snapshots and templates:** full copies, limited to 30 per project and 50 per
  user. Twelve templates are built in.

## Keep

- The pure engine and its invariant tests
- Ownership checks on every query
- The autosave loop (one save at a time, with a flush on leave)
- The read-only share design

## Findings

The stage that fixes each open one is in `HANDOFF.md`.

1. **Rejected:** the lockfile is in sync.
2. **Fixed:** the README and the home page are real now.
3. **Fixed:** lint crashed because `eslint-plugin-react` 7 calls an API that
   ESLint 10 removed. Setting the React version avoids that call.
4. **Built:** password reset and email confirmation. They are sent for real once the
   email provider has a key.
5. **Fixed:** every component has its own profile (`src/lib/simulation/profiles.ts`),
   with the maker's published limit where there is one. See ADR 3.
6. **Fixed:** a loop runs if an async call or a queue closes it, and its work
   arrives one tick later. Fully synchronous loops are refused by name.
7. **Fixed:** the load profile and outages are saved with the project, shown
   on share links and included in JSON files (`src/lib/simulation/run-settings.ts`).
8. **Fixed:** each save names the version it started from. A stale tab stops and
   asks whether to load the newer copy or keep its own
   (`src/features/workspace/autosave`).
9. **Fixed:** `validateTopology` builds nodes and edges from known fields only and
   limits text (`src/lib/topology/io.ts`, `limits.ts`).
10. **Fixed:** Better Auth is past the 1.7.16 security release, `shadcn` is a dev
    dependency, and every file uses `cn` from `src/lib/utils`.
11. **Fixed:** the engine runs in a Web Worker, so it never holds up the page. See
    engine timing below.
12. **Mostly fixed:** components can add copies by themselves, runs are compared, and the
    limit of a design can be found. Copies of a database share only the reading. Cost was dropped, and shards are an idea for later.

### Also found

- **Fixed: large saves retried forever.** Server actions stop at 1 MB, and autosave
  treated that as a network error. It now stops and says why.
- **Fixed: repeated built-in templates overlapped.** Each lands in free space.
- **Fixed: latency was 2-10 times too high under load** for components that handle
  several requests at once. See ADR 2.
- **Fixed: no buffer by default.** Servers keep 511 requests waiting. A component set to
  keep none still loses nothing below 100% load, where single requests would (87% at 80%).
- **Fixed: latency in retry storms was about 2.5 times too high at p95.**
- **Accepted: huge diagrams open slowly.** 500 components and 450 links take about 2 to 4 s
  to appear, and 500 is the most there can be.
- **Fixed: saving a large diagram as an image froze the page.** `src/lib/export-image.ts`
  puts the page's styles in the picture once instead of on every element. 120 components
  went from 18 s to 1.6 s, and the largest design takes 2.8 s. Checked in Chromium,
  Firefox and WebKit. Real Safari still has to be tried.
- **Fixed: diagrams from before the redesign looked cramped.** They are spread out when
  read, and stored that way with the next save. Saves now keep the size of each card. Older
  saves are told apart by where traffic sits, which can be wrong for a diagram made on this
  branch before the fix: it then opens about 14% wider apart, once.
- **Fixed: a job whose worker failed vanished.** It goes back in its queue and is tried
  again (ADR 2). Results name what makes the jobs fail when that fills the queue.
- **Fixed: ten saves at once could pass the limits** of 30 snapshots and 50 templates. Tried
  against a real Postgres: 33 and 55 were kept before, 30 and 50 now.
- **Fixed: a long link label hid behind the cards** when they are close. It wraps now.
- **Fixed: two designs on one canvas were run as one,** which mixed their numbers.
- **Tests:** the logic has unit tests, and the pages and server actions are tested in real browsers (`e2e`).
- **Open: scaling follows the work, not the places.** A component that is full of waiting requests but
  not busy doesn't add copies.

## Engine timing

Measured at the end of Stage 3 on a 4-core machine.

Median time per tick in Node, with every policy on:

- 50 nodes, 80 edges: 0.3 ms
- 200 nodes, 400 edges: 0.9 ms
- 500 nodes, 1000 edges: 3 ms

A run is 3000 ticks, so at most about 1 s, 3 s and 9 s. The workspace needs the whole run
before it can explain it, so in Stage 4 the engine moved to a Web Worker.

In a browser with 500 components and 450 links, playing, panning and dragging stay at
60 frames a second. Only cards on screen are drawn: with all of them drawn, a second of
the run took about 370 ms.

Measured again at the end of Stage 5, in a browser with 498 components and 497 links: the run
is explained after 3.4 s, the right size is found in 1.6 s (it was 18 s), and the limit in
12 s, of which 7 s is the climb being shown. Response times are worked out only for the
last tick of each second. Since then every tick is counted (ADR 2), which makes a run of a large design about 30% longer. **Still slow:** with retries on
every link of such a design, a run takes about 25 s (measured on 2027-01-01 without a browser and before every tick
was counted, 17 s before requests that are tried again were told apart). Finding a size took about a minute before that, and was not measured again.

## Packages

Matched to what `create-next-app` 16.5.3 ships: React 19.3.1, ESLint 10,
`eslint-config-next` 16.5.3, TypeScript 5. Production advisories went from 70 to 0.

Held back on purpose:

- **TypeScript 5:** `eslint-config-next` 16.5.3 supports versions below 6.1 only.
- **`postgres` 3:** version 4 changes how dates are sent, and Drizzle support is
  unconfirmed.
- **`fast-check` 4 and `@types/node` 20:** not needed to match Next.js. Vitest 5
  asks for `@types/node` 22 or later, which is a peer warning only.

## Competitors

Read from public pages on 2026-12-24. Breakscale's wiki and Chinilla's pricing
page could not be read.

- **Breakscale** ([repo](https://github.com/xevrion/breakscale),
  [post](https://community.vercel.com/t/breakscale-a-system-design-simulator-where-every-number-is-measured/49917)):
  open source, no account. Simulates individual requests with measured
  percentiles. Has autoscaling, replicas, shards, richer faults, run comparison
  and a 49-step learning path. No cost feature is mentioned.
- **Chinilla** ([site](https://chinilla.com/),
  [engine](https://chinilla.com/runtime/engine-methodology/),
  [costs](https://chinilla.com/canvas/cost-modeling/)): cost modelling, run
  comparison, AI diagram generation and lessons, but only 7 generic building
  blocks. Its pages disagree about what is free.

**Where we can win:** named technologies with sourced defaults, a clear "why did
it break" explanation, and capacity reports with cost. Flow simulation also costs
the same at any request rate.

**What only brings us level:** guest mode, autoscaling and run comparison (all done).
