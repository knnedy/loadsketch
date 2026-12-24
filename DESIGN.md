# Design direction

- **Status:** chosen by the user. It is at `/design` with `pnpm dev`, and the whole page
  is being worked out there before the app moves to it.

## The page

One frame with fixed places, so nothing covers the diagram. The canvas is set into it.

- **Top:** menu, project name, undo, find and share. A pill with the verdict shows
  whenever the results don't, so the answer is never said twice.
- **On the canvas:** a small dock with only what adds something: add, group, note and
  templates. Tidying up is next to the zoom. The library opens beside the dock and
  stays, to add several. Components can be clicked or dragged in.
- **Right:** one panel. It shows results, or the settings of what is selected: a
  component, link, group or several at once.
- **Bottom:** the run. Controls on the left, live totals on the right, and a timeline of
  answered and lost requests. Its floor is red while requests are lost, a label marks
  where it breaks, and outages are striped.
- **Closing things:** a cross closes what is on top, so settings go back to results.
  The run shrinks to a small pill. Command \ leaves only the canvas. If everything was
  in view before, the diagram grows into the space.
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

## Type, colour and surfaces

- **The failure is the largest text** (20px). A component's name in the panel is 17px,
  figures are 16px, everything else is 13px, and labels are 12px or 11px. Type is Geist.
- **One filled button at a time**, for the next step. Every other button is quiet.
- Blue is traffic and actions, with its own step for charts in dark. Amber is waiting or
  nearly full, red is lost. Soft tints behind logos show the kind of component.
- **An edge is drawn once.** What sits on a surface gets a hairline (`--edge`), and what
  floats gets one soft lift (`--lift`), never a border and a wide shadow together.
- Space separates sections. Lines are kept for the parts that fold open.
- p99 is spelled out once per screen as "Slowest 1% (p99)".

## What we learned

The first rounds drew each component as a machine, a glass, a swarm or a building. They
competed with the diagram, so they were removed. The purpose is to see what breaks, and
the interface should not need explaining.
