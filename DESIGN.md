# Design direction

- **Status:** chosen by the user. It is at `/design` with `pnpm dev`, and the whole page
  is being worked out there before the app moves to it.

## The page

One frame with fixed places, so nothing covers the diagram. The canvas is set into it.

- **Top:** menu, project name, undo and a pill with the verdict. The pill opens results.
- **Left:** add, templates, group, note, tidy, find. The library opens over the canvas
  and stays, to add several. Components can be clicked or dragged in.
- **Right:** one panel. It shows results, or the settings of what is selected: a
  component, link, group, note or several at once.
- **Bottom:** the run. Play, live totals, traffic, and a timeline of answered and lost
  requests. Outages are striped, and a red strip marks when requests were lost.
- **Closing things:** results and the run both close. The run shrinks to a small pill.
  Command \ leaves only the canvas. With results closed, selecting something with
  settings opens the panel until it is deselected.
- **Small screens:** the panel is a sheet, and the tools become one add button.

## How it helps

- **Results** say what broke first, when and why, then what is close to breaking, then
  where a slow request spends its time. Each one is a click from its place and moment.
- "Find the right size" runs the engine for the smallest size that works, then adds
  about a third so it isn't left at its limit.
- **Every card shows its whole run:** traffic against its limit as a dashed line, red
  above it. A queue shows how much is waiting. The future is dimmed.
- **Groups** say how much comes in and the worst state inside. **Links** say their
  protocol, share, retries and breaker. Dashed means the sender doesn't wait.
- **Notes** are coloured paper, so they are never taken for a component. They are as
  tall as their text, and boxes can be ticked without opening them.
- **Quick actions** sit above a selection and in the right-click menu.
- Zoomed out, a card keeps only its logo and its name or problem, drawn larger.

Scrollbars are thin, float over the content and show only while in use. Lists fade where
there is more to see.

Type is Geist. Blue is traffic and actions, with its own
step for charts in dark. Amber is waiting or nearly full, red is lost.
Soft tints behind logos show the kind of component.

## What we learned

The first rounds drew each component as a machine, a glass, a swarm or a building. They
competed with the diagram, so they were removed. The purpose is to see what breaks, and
the interface should not need explaining.
