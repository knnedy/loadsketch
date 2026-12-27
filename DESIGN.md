# Design direction

- **Status:** chosen by the user and used by the workspace and shared diagrams. The
  other screens have its colours and are redesigned in Stage 6.
- Tokens and shared parts are in `docs/design-system.md`.

## The page

One place for each job, so nothing is said twice and nothing covers the diagram.

**Designing comes first.** A project opens as a clean diagram, and nothing is worked out.
Some people only want the drawing. **Run** adds the traffic, the charts and the results,
and **Stop** goes back to the design.

- **The canvas fills the window.** Everything else floats over it, so nothing on it moves
  when something opens. There is no sidebar.
- **The bar at the bottom is what you are doing.** While designing: one Add button,
  templates, group, note, tidy up, undo and redo. While running it becomes the player:
  play, the timeline, speed and traffic.
- **The library** opens above that bar and closes after one pick, a drag or a click away.
- **Top left is what happened,** only while running: what broke, what to do and three
  figures. "More" has what came close, where time goes, every number and how they are
  worked out. Closed, it keeps the headline.
- **Right is what you selected,** and only then. Placing a component doesn't open it.
  Closing it moves the diagram back.
- **The top** has the project: menu, name, run, export and share.
- **Bottom right** is for getting around: find, zoom and show everything.
- **The diagram opens whole,** never above 100% and with room around it. Adding a
  component never changes the zoom. Command \ hides the settings and the results.
- Its dots keep their size at every zoom, so they can always be seen.
- **Cards are small,** 176 by 104, so five fit side by side at full size.
- **Small screens:** settings are a sheet, and the results start as their headline.

## How it helps

- **The run** says what broke first, when and why, then what came close. Each one is a
  click from its place and moment. Settings and the answer are in view together.
- "Find the right size" runs the engine for the smallest size that works, then adds
  about a third so it isn't left at its limit.
- **While designing, a card** has its logo, name and how it is set up.
- **While running, a card shows its whole run:** traffic against its limit as a dashed
  line, red above it. A queue shows how much is waiting. The future is dimmed.
- **Groups** say how much comes in and the worst state inside. **Links** say their
  protocol, share, retries and breaker. Dashed means the sender doesn't wait.
- **Notes** are coloured paper, so they are never taken for a component. They are as
  tall as their text, and boxes can be ticked without opening them.
- **Quick actions** sit above a selection and in the right-click menu.
- **A shared diagram** has no tools and no settings. It opens as a design too. People
  can run it, change the traffic and take things down, in their own tab.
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

A later round only tidied inside each area, and the page got emptier, not better. Where
things sit on the whole page comes before the polish of any part.
