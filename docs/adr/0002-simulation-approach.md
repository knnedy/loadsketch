# 2. Average flow or individual requests

- **Status:** accepted
- **Date:** 2026-12-24

## Context

The engine moves average flow through the diagram in 0.1 s ticks. Some
competitors simulate every request instead and measure latency directly. This
compares the two on accuracy, speed and effort.

The comparison uses a small request-by-request simulator in
`src/lib/simulation/reference`, used only by tests. It matches textbook queueing
formulas. It assumes a component runs capacity x latency requests at once
(Little's law), and it leaves out breakers, rate limits and killed nodes.

## Accuracy

**Success rate** agrees within 2 points when a component has a buffer, including
under overload, timeouts and retry storms.

With **no buffer**, the default for most components, random bursts lose requests
that averages do not show. At 80% load on ten workers the engine reports 100%
success and the reference 87%.

**Latency** agrees for a component that handles one request at a time. For one
that handles several, which is nearly all of them, the engine was far too high.
It applied the one-worker formula, latency / (1 - load), to every component.
"Corrected" counts the workers and is what the engine now does:

| p95, ms | Before | Corrected | Reference |
|---|---|---|---|
| One worker, 80% load | 150 | 150 | 159 |
| Ten workers, 50% load | 599 | 302 | 304 |
| Ten workers, 80% load | 1498 | 336 | 342 |
| Ten workers, 95% load | 5991 | 700 | 622 |
| Four-step chain, 90% load | 766 | 129 | 141 |
| Timeouts, 130% load | 6424 | 773 | 746 |
| Retry storm, 120% load | 13605 | 2362 | 964 |

The corrected version is still weak in a retry storm, because the averages count
the full wait for attempts that are refused at once.

## Speed

Time to simulate ten minutes of a four-step chain in Node. The reference was
timed over 30 s and scaled up.

| Client load | Average flow | Individual requests |
|---|---|---|
| 100 req/s | 0.1 s | 0.2 s |
| 1,000 req/s | 0.1 s | 3 s |
| 5,000 req/s | 0.1 s | 13 s |
| 20,000 req/s | 0.1 s | 42 s |

Average flow costs the same at any load. Individual requests at 100x speed only
work up to roughly 2,000 req/s on this diagram.

## Options

- **A. Keep the engine as it is.** No effort. Latency stays 2-10 times too high for
  most components under load.
- **B. Keep average flow and correct the latency formula.** Small: one formula,
  its tests and the wording of the assumptions. Every latency figure changes.
- **C. Replace the engine with individual requests.** Large: every policy, the
  summary, the particles and most engine tests are rewritten. Runs with the same
  settings differ by seed, and high loads become slow.
- **D. B now, and individual requests later as an optional "detailed run".** Medium
  to large, and two engines must then agree.

## Recommendation

**B.** It removes nearly all of the latency error and keeps runs instant at any load.
The effect of bursts on components with no buffer should be handled when
components get realistic defaults in Stage 5, since real servers do have a queue.

## Decision

Option B, chosen by the user on 2026-12-24. The formula is `waitForWorker` in
`src/lib/simulation/latency-estimate.ts`.

- An idle component has exactly the latency it is given. Load adds a wait for a free
  worker, limited by the buffer and the timeout.
- Tests hold p50 and p95 within 10-20% of the reference for seven cases.
- With no buffer there is nowhere to wait, so latency stays flat as load rises. The
  reference agrees, but it also refuses requests and the engine does not until 100%
  load. Realistic buffers in Stage 5 are the fix.
- Retry storms remained about 2.5 times too high at p95. Fixed below.

## Queues, December 2026

A queue used to send at its own speed even when nothing could take the messages, so
they were lost and the queue stayed empty. Now (`src/lib/simulation/handover.ts`):

- A reader is given what it has room for in this tick, after its other traffic. It
  is given nothing while it is down. The queue keeps the rest, up to its buffer.
- Readers that share a queue ("one of its links") take each other's part when one is
  busy. When each gets every message, the queue keeps a message until the slowest has
  it, and a slow one never holds up the others. Once the queue is full, only the slow
  one misses messages, and each of those counts as lost.
- When the queue is full, new messages are refused. Real ones differ: some refuse,
  some drop the oldest. The amount lost is the same.
- A queue with no reader empties at its own speed, as if something outside reads it.
- A job that fails goes back in the queue and is tried again until it works, whatever
  made it fail: its worker, something the worker calls, or giving up in the worker's
  line. It keeps its place, so a full queue refuses new messages first.
- **Left out:** real queues wait a while before trying again (30 s by default in SQS),
  and can set a job aside after a number of tries. Here it is tried again at once, for
  as long as it takes.

## Response times, December 2026

Each node now tracks how long a request takes when it succeeds and when it fails
(`src/lib/simulation/outcome.ts`), because a refusal is instant and a success is not.
Shown response times cover **answered requests only**, here and in the reference.

| p95, ms | Before | Now | Reference |
|---|---|---|---|
| Retry storm, 120% load | 2362 | 1067 | 984 |
| A 500 ms call made for 1 in 10 requests | 1518 | 417 | 374 |

The last row was wrong because a call that only some requests make counted for all
of them. Its typical time was 374 ms and is now 23, against 24. When about half the requests take
the slow path the typical time is still too high, 145 against 60, because one curve
stands for two groups.

## Fast and slow answers, December 2026

One average and one spread per component hid that a cache answers some requests at
once and sends the rest to a slow database. Response times now keep up to four groups
of requests, each with its own share, average and spread (`groups` in
`src/lib/simulation/latency-estimate.ts`). The two groups that differ least are joined
when there are more, which keeps the overall average and spread exact.

A caller that makes several calls at once now waits for whichever ends last. It used to
wait for the call that is slowest on average, which is too short.

| Half / 95% / 99% within, ms | Before | Now | Reference |
|---|---|---|---|
| A cache that answers half, 200 ms database | 70 / 472 / 819 | 43 / 487 / 795 | 45 / 494 / 818 |
| A cache that answers 95% | 14 / 157 / 320 | 17 / 85 / 351 | 17 / 88 / 362 |
| Three calls of 100 ms at once | 75 / 304 / 461 | 163 / 415 / 567 | 163 / 416 / 575 |
| A 300 ms call that 30% make | 12 / 551 / 1028 | 45 / 553 / 1023 | 46 / 541 / 1030 |

Tests hold eight such designs within 10% at all three points. A run of 500 components
takes about a quarter longer, 9 s against 7 s, on a design made to be hard.

## Slow calls, December 2026

A slow database used to slow down nothing in front of it, and callers waited forever.

- **Holds at once** (`atOnce`, `src/lib/simulation/hold.ts`). A request takes a place from
  the moment work on it starts until everything it called has answered. When all places
  are taken, new requests wait in line and then are refused, however little work there is.
  The default grows with the capacity and time per request, unless someone sets it.
- **Gives up after** (`timeoutMs` of a link, 30 seconds by default). Then the call has
  failed for the caller and may be tried again. The other side still does the work.
- A failed call is tried again only after the caller knows that it failed.
- How long calls take is measured twice a second and used from then on, so an effect
  arrives up to half a second late. Whether requests succeed is worked out every tick.

Tests hold nine such designs within 2.5 points of the reference on success and 15% on
response times. One is a database with room to spare that stays down for good, because
callers give up and try again. The engine shows that too.

**Left out:** callers that give up while the other side still has the request in line do
not take it out of that line. Requests that wait in a queue have their own time limit.
Autoscaling looks at work and not at places, like the CPU rule of Kubernetes, so a server
that is full of waiting requests adds no copies.

### What runs at once is the limit

Some components have no speed of their own, only a number they run at the same time:
functions, workers, warehouses, model servers. For those the requests a second follow
from that number and the time each one takes: 1,000 functions of 5 seconds are 200 a second.

- `capacity` of a node is what one copy really finishes: the lowest of its own speed
  (`power`) and `atOnce` divided by the time per request.
- A bigger component holds more by default. A slower one doesn't.
- An older design that gave such a component a speed keeps that speed until its time or
  number at once is changed.

## Load balancers check their servers, December 2026

A load balancer used to keep sending to a server that was down, for the whole outage.

- After `noticeS` it leaves that server out, and the others get its requests by their
  weights (`src/lib/simulation/health.ts`). Retries that were on their way go along.
- `returnS` after the server is back, it is used again.
- With every server down it sends to all of them, which AWS documents.
- It only looks at whether a server is down. One that is slow, full or failing stays in use.
- The times are averages. A real check comes at any moment, so with two checks of 30
  seconds it takes 30 to 60 seconds, and we use 45. ADR 3 says where the times come from.
- It can be switched off, for a load balancer in front of services that do different jobs.
  We can't tell those apart from the drawing.

Tests hold four such designs within 1 point of the reference on success, over 16 runs with
checks at different moments.

## Caches fail and refill, December 2026

A cache that was down used to fail every request, and came back with everything in it.

- **Go on without it** (`passesOn`). While a cache is down its requests go to what is behind
  it, at no extra time. On for caches in front of a database, off for CDNs, because visitors
  reach the servers through them. With nothing behind it, requests fail.
- **Items to fetch again** (`items`, `src/lib/simulation/cache.ts`). It comes back empty. A
  request for a missing item goes on, and brings the item back if that works. So a busy
  cache fills quickly, and one with a failing database behind it hardly fills at all.
- A run starts with everything in the cache.
- **Left out:** every item is asked for equally often. In real systems a few are asked for
  most, so the first part comes back sooner and the last part later. 10,000 items is our estimate.
- A cache drawn beside a database instead of in front of it has nothing behind it. Its
  settings say so.

Tests hold five such designs within 2 points of the reference on success. They are 0.6 apart
at most. One has a database so small that the cache is still filling when the run ends.

## Copies behave like real ones, December 2026

Copies used to multiply everything, and going down always took all of them.

- **Losing some copies** (`src/lib/simulation/copies.ts`, `Outage.copies`). Their part of the
  requests fails until callers notice, in the time of the load balancer in front, or 7.5
  seconds. Then the others get everything. Queues never hand anything to a copy that is down.
- A cache loses the part of its items that the copy kept. Those requests go on to what is behind
  it, and the others fill that part again. The same happens once the copy is back.
- A component that adds copies by itself starts another when it is below its least, or busy.
- **A database shares only its reading** (`oneWriter`). Every copy has to do each write, so n
  copies can do `n / (n × writes + reads)` times the work of one. A copy that goes down
  is one that only reads. Databases that split their data, like Cassandra, still
  multiply everything. SQLite can't have copies.
- **How much is reading** is set on the client, 95% unless changed, which is our estimate. A
  cache answers only reading, so more of what gets past it is writing. What is handed
  off or comes from a queue counts as writing.
- **Partitions.** One copy of a worker reads each partition, as Confluent's documentation says
  (docs.confluent.io/kafka/design/consumer-design.html). More copies get nothing. "Find
  the right size" and "Make room for more" add partitions along with the copies.
- **Left out:** the writing copy going down, reading old data from a copy that is behind, and
  messages that are spread unevenly over the partitions.

Losing copies stays within 2 points of the reference on success. A database that is far too
small is within 3, because a real one refuses more writes than reads and the engine treats them
alike. The reference has no queues that wait, so partitions have tests of their own.

## A full component slows whoever calls it, December 2026

"Slow calls" above was right on average only. A server in front of a full database swung between
sending far too much and far too little, about twice a second. Success was up to 13 points too low
and times up to 3.5 times too long.

- A component can't have more calls waiting than it has places. So the line behind it is at most
  its places, less the ones that are being worked on (`src/lib/simulation/pressure.ts`).
- It goes as fast as the slowest thing it waits for, and starts only what keeps that line full.
- When the line behind it is too short for that, the full component refuses the rest, as before.
- It isn't used when callers stop waiting sooner than that line takes.

Tests hold eight such designs within 2 points of the reference on success and 10% on the
typical and slowest times. Among them are two servers sharing a database, two tiers and a cache in between.

With 500 components, and a hundred full databases among them, a run takes 7.0 s where it took 6.2 s.

## Messages that pile up, December 2026

A queue whose worker can't keep up loses nothing for a long time, so the run said "Everything keeps up".

- A line that is still there at the end is now a problem, "Kafka falls behind from 2:23", unless it was left
  by an outage and is getting shorter (`src/lib/simulation/verdict.ts`).
- "Find the right size", the limit on the traffic slider and the headline use that same rule.
- When nothing is wrong, the headline says what waited in the meantime, and when it was gone.

## Something gets slow, December 2026

Real systems get slow more often than they go down (`src/lib/simulation/slow.ts`, `Outage.slow`).

- Each request takes so many times as long, and the component still does as many at once. So it
  finishes as many times fewer in a second. Rate limits stay as they are.
- What it calls keeps its own speed. Whoever calls it waits longer, and can run out of places.
- A run is played with a slower design for those seconds, so every other rule works as usual.
- The results name it as the cause for whatever fills up, gives up or falls behind because of it.

Tests hold five such designs within 2 points of the reference on success, among them callers that
fill up first and callers that give up.

## Ways out for a full database, December 2026

"Find the right size" used to raise the limit of a database without saying what to buy. It now
tries each way by itself, by running the engine again (`src/lib/simulation/remedies.ts`).

- **A bigger machine** is found as before.
- **Read copies** share only the reading, and there are 15 at most, as on Amazon RDS. When that
  isn't enough, the list says how much of the traffic writes.
- **More caching** raises the cache in front of it, or puts in a new one that answers 80%. A cache
  never answers what writes, and finds 99% of the reading at most. That 99% is our estimate.
- Calls that hand something off, and jobs from a queue, count as writing, so no cache helps those.
- With several caches in front, caching is left out, because none of them decides it alone.
- DynamoDB, Cosmos DB, Firestore and BigQuery have no machines to choose, so theirs is a higher limit.

Tests apply each way to the templates that fill a database, and the problem has to be gone.

## The page about the numbers, December 2026

`/numbers` shows how close the engine and the reference are, and is linked from the results. The
numbers on it are written by the tests themselves, to `src/lib/simulation/reference/agreement.json`,
and those tests fail when the file no longer fits. After a change to the engine, run
`pnpm vitest run discrete-event -u` and read what changed. What we leave out is on the page
too, so a change here belongs there as well (`src/app/numbers/page.tsx`).

## Traffic that goes nowhere, December 2026

A client that isn't linked to anything had all its requests "answered", because nothing could refuse
them. Now it sends nothing, and a design where no client is linked has no run at all. What no traffic
can get to is named in the results, because the run says nothing about it.

## Goals, tried and taken out, December 2026

A run could be checked against a goal like "99% within 300 ms". It was right on every design it was
compared on, but said nothing new: on the examples it blamed the component that the results already name.

Designs made at random for it found a fault, and that fix stays. A server with a limit on requests at once made
the wait for a busy component behind it disappear, so its slowest 5% showed 204 ms where the reference has 437.
The line there was taken for everything there is to wait for, also when it wasn't full (`pressed` in `step.ts`).

The reference changed too. Requests that are on their way when the run ends still get their answer, and copies
of a database share one line, because "Can keep waiting" is meant for all of them together.

## What fails after a hand-off is lost, December 2026

A caller that moves on isn't told when the call fails. Only what was refused counted as lost, and a call that got in and
failed after that, there or further on, didn't count at all. Now it does. A queue still puts its failed jobs back.

## Trying again asks for the same thing, December 2026

Every attempt used to be a new draw: a request that missed the cache could find it there the second time. So
retries seemed to get around a full database. The Web app at double traffic, with 3 retries on every link, said
100%. The reference made the same mistake, so the tests agreed. It was changed first.

- What a cache didn't have, it doesn't have for the next attempt either. A call that only some requests need is
  needed again by those. A load balancer may pick another server, where the request is still the same.
- The engine tells such **kinds** of requests apart (`src/lib/simulation/again.ts`), only below links with
  retries. New requests and those tried again travel as two groups, because after a cache nearly all that is
  left can be ones it has already missed.
- That design now says 74%. At a tenth of its size it is 72.9% against 72.1%. With retries only at the
  client it is 92%. As they come, all 12 templates give the same numbers as before.
- **Limit:** a component tells at most 24 kinds apart, enough for four calls that only some requests need. For the
  calls after those, every attempt still counts as a new request. With six we say 26% where it is 23%.
- **Left out:** an item that comes into the cache while the request waits to be tried again.
- Not seen by averages: a server at 90% of its limit can fall into a retry storm from one small burst, and stay there.

Such a design also showed an older mistake. A full line of 20 places or fewer counted as very uneven, so the slowest
5% showed 2,318 ms where the reference has 1,063. Everyone waits about as long there, and now it says 1,007.

## Waits close to the limit, January 2027

The wait for a free worker stopped growing at 95% busy, so it was never more than 20 times the time between two
requests. In the reference a server at exactly its limit has a typical answer of 979 ms where we said 151.

At its limit a line has no usual length. It grows with the square root of time, and over a run of T seconds it is
4/3 x sqrt(T / (pi x capacity)) seconds long on average. The wait is now that or the usual formula, whichever is
shorter (`waitForWorker` in `latency-estimate.ts`). So nothing changes until a server is nearly full.
A wait never gets longer than the line allows or people wait, and past the limit the line itself says how long it is.

| Typical / slowest 5% / slowest 1%, ms | Before | Now | Middle of six runs of the reference |
| --- | --- | --- | --- |
| 100 a second, 100% busy, one worker | 151 / 608 / 922 | 1,145 / 2,894 / 3,937 | 979 / 3,354 / 3,841 |
| 1,000 a second, 98% busy, 20 workers | 31 / 93 / 132 | 51 / 170 / 247 | 51 / 140 / 193 |

Runs differ up to six times from each other there, so the test only asks to be among them.

## A second is all of its ticks, January 2027

A run shows 300 seconds of ten ticks each, and used to show only the last tick of each. Retries come back in waves,
often exactly once a second, so that tick could always miss them: a server that got 120 requests a second said 60.
Now every rate is the average of the ten ticks (`second.ts`). Lines and response times are still those at the end of
the second. The 12 templates as they are change by at most 0.2 points. With three retries on every link, SaaS starter
went from 53.8% to 62.1% answered, and the others by less than a point.

The ticks in between leave out response times (`count` in `step.ts`), but a run still takes about 15% longer, and
about 30% longer with 434 components.

## A limit on retries, January 2027

A link can limit its retries to a part of its new requests, such as 10%. It is off by default, so no design changes by
itself. Finagle and Envoy have the same idea. Each new request adds that part to a budget, a retry takes 1, and what is
left fades over about ten seconds (`step.ts`). When more calls fail than the budget covers, that part of them isn't
tried again, and those requests have failed.

Six templates with three retries on every link were tried with a limit of 10%, 20% and none, after a 3x spike and a
slow component. The limit always beat unlimited retries after the spike. Five of the six recovered with it. Web app
didn't: with a limit on every link the retries still add up. With 5% failing at random the limit costs nothing on
five of the six, but M-Pesa checkout answers 79% instead of 97.5%.
It isn't always better: Resilient API with a slow component answers 82.7% with it and 92.7% without.

Next to the simulator that follows every request, a spike on a slow database gives 10.2% against 10.2% without the
limit and 75.5% against 75.9% with it. The budget counts for a whole link, where real servers each keep their own.
