# 5. How the most traffic a design can take is found

- **Status:** accepted
- **Date:** 2026-12-27

## Context

"How much can this take?" needs one number, what stops it there, and what would stop it
next. Trying many runs is slow, and shows only the first: once something is full, less
traffic reaches everything behind it.

## Decision

Until something is full, everything in the engine grows in step with the traffic. So
`src/lib/simulation/limits.ts` makes one run in which nothing can fill up, and reads how
much reaches each component. Its capacity divided by that is the traffic it can take. A
rate limit is a limit of its own. So is the number it can hold at once, with the time it
waits for what it calls. The lowest of the two sizes is shown.

Then the real design is run with traffic climbing past the lowest one, and that run is
what people watch.

- It is traffic it can take for as long as it lasts. A waiting line that keeps growing is
  too much, even if nothing is lost within the five minutes.
- Components that add copies count with the most they may have, because more of them only
  take time.
- Outages and the chosen traffic are left out, and come back afterwards. Nothing about the
  climb is saved.
- Limits within 5% of each other count as one, or making room for one would change nothing.

## Consequences

- Tests check that the climb fills up the component that was named, at the traffic that
  was named, for every template and for random designs.
- **Left out:** money, limits of a machine or an account, and traffic with another mix.
