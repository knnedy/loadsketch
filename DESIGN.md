# Design direction

- **Status:** chosen by the user. It is at `/design` with `pnpm dev`, and the whole page
  is being worked out there before the app moves to it.

## Clean plus

The user liked Clean, but it was too simple and no improvement on the current app. Clean
plus keeps the calm look and adds answers the current app doesn't give.

- **What happened:** what broke first, when, why and what is close to breaking next, each
  a click away. "Find the right size" runs the engine for the smallest capacity that
  works, then adds about a quarter so it isn't left at its limit.
- **Every card shows its whole run:** traffic against its limit as a dashed line, red
  above it. A queue shows how much is waiting. The future is dimmed.
- **Timeline:** answered and lost requests over time, live totals, three speeds. A red
  strip marks when requests were lost, because small losses are thin at true scale.
- **Building:** the full catalog on Command K. A new component goes beside the selected
  one, connected. Undo and redo, with a slider drag as one step.
- **Layout:** answer top left, tools top centre, settings right, run at the bottom. The
  main path runs along the bottom row, so the answer covers nothing.

Type is Geist. Blue is traffic and actions, amber is waiting or nearly full, red is lost.
Soft tints behind logos show the kind of component.

## What we learned

The first rounds drew each component as a machine, a glass, a swarm or a building. They
competed with the diagram, so they were removed. The purpose is to see what breaks, and
the interface should not need explaining.
