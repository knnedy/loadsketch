# 4. How copies are added and removed

- **Status:** accepted
- **Date:** 2026-12-27

## Context

A server that adds copies when it is busy still breaks in a sudden spike, because new
copies take time to start. That is the thing to learn, so the timing has to be right.

## Decision

Servers and workers can have a fixed number of copies or an automatic one. It is off
until someone turns it on. The rules (`src/lib/simulation/autoscale.ts`) are the defaults
of the Kubernetes HorizontalPodAutoscaler, read in its documentation on 27 December 2026:

- It checks every 15 seconds, on the average of those 15 seconds.
- It wants `copies × busy / target` copies, rounded up, and does nothing within 10%.
- Copies that are still starting count as idle, so it doesn't ask for them twice.
- One check at most doubles the copies, or adds 4 if that is more.
- It removes copies only down to the most it wanted during the quiet time.

**Our estimates**, which people can change: 70% busy, 30 seconds until a copy is ready,
and 60 seconds of quiet. Kubernetes waits 300 seconds, but a whole run lasts 300.

"At least" is the number of copies someone already set, so turning it on or off never
loses it. Nothing is stored but the settings, in the diagram itself.

## Consequences

- The share of requests answered is within 5 points of a simulation of single requests,
  for a jump to 3 and 5 times the traffic.
- **Left out:** the delay before measurements arrive, starting copies using up a machine,
  limits on machines, and growing by the length of a queue. A worker behind a queue grows
  because it is busy.
- A copy that is removed finishes its work. Nothing is lost by removing it.
