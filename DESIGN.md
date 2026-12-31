# Design direction

- **Status:** chosen by the user and used by the workspace, shared diagrams, the
  projects page, sign-in, the home page, and the empty, loading and error screens.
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
  the time on the left, the traffic on the right.
- **The library** opens above that bar and closes after one pick, a drag or a click away.
  It is a grid of logos with the kinds beside it, and opens with twenty to start from, so
  nobody faces the whole list. The arrow keys move through it as it looks.
- **The tools have their names** beside them where there is room, and say what they do when
  pointed at.
- **Top left is what happened,** only while running, in one line: what broke, what it cost
  and the button that helps. Pressing it opens the rest, and "More" has what came close,
  where time goes, every number and how they are worked out.
- **Right is what you selected,** and only then. Placing a component doesn't open it.
  Closing it moves the diagram back. It is as tall as what it says.
- **A component's settings** open with what it can take, with a block for each copy and
  the count beside them, so one more shows what it adds. While running, the same place
  shows how much is in use. Then its numbers, then what it is connected to.
- **A link's settings** open with the link itself between its two ends, drawn as it is on
  the canvas, and its label is written on the line. Both ends, and each connection of a
  component, can be pressed, so a design can be followed without leaving the panel.
- **The top** has the way back, the project with its menu, run, export and share.
- **Windows** about a design show that design. The safe answer leads, and anything that can't
  be undone says what is lost and asks once more.
- **Version history** shows a version large, and what going back to it would change.
- **Export** shows the picture before it is saved, in either theme, with or without its
  background and notes. Nothing selected is ever in it, and a run is paused at its moment.
- **Bottom right** is for getting around: zoom and show everything. Finding is with the
  tools, and on a shared link, which has none, it is here.
- **The diagram opens whole,** never above 100% and with room around it. Adding a
  component never changes the zoom. Command \ hides the settings and the results.
- **Run doesn't move the design.** It only grows, when leaving the notes out of view makes the
  cards clearly larger. Settings and open results never stand on both sides: opening settings
  turns the results back into their line. Where cards would get too small to read, a panel
  lies over the design instead, and only what is selected moves into view.
- Its dots keep their size at every zoom, so they can always be seen.
- **Cards are small,** 176 by 104, so five fit side by side at full size.
- **On a phone a design opens where its traffic starts,** large enough to read, because all of
  it would be too small. One button goes between that and the whole design.
- **On a phone settings are a sheet,** and what was tapped moves into view above it. Its handle
  makes it taller, and a swipe down sends it away.

## How it helps

- **The run** says what broke first, when and why, then what came close. Each one is a
  click from its place and moment. Settings and the answer are in view together.
- **The open results have three views** under one answer that stays in place. "Result" has
  the figures and what a change did. The full counts and the method stay closed there until someone wants them.
- **"Speed"** has each step start where the one before it ends. The slowest has the colour, and says
  whether it works or waits, because only waiting is helped by more room.
- **When a service is slow by itself,** "Speed" says what the wait costs and offers not to wait for it, with
  what is given up. Only when the engine saw that it helps and nothing more is lost. A dot on the view says so.
- **A run tests one design at a time.** When a canvas holds several, the first row of the player says which
  one, and the others fade. A click on a faded one tests that. "Both together" adds their requests up. Added up
  without asking, one headline spoke for two systems, and only one of two breaks was named. Linking them
  makes them one design, and the row goes away.
- **"What happened"** is one line from cause to effect: the traffic, what broke, what came close and what
  added copies. It follows the player, and each step goes to its moment. It opens first when copies were added.
- **"This looks wrong"** is the last row under how the numbers are worked out, where a doubt ends up. The
  report is written here and sent on GitHub. The design is only attached when someone switches that on.
- **Lost** is every request without an answer, plus messages lost after a hand-off. When
  trying again saved every request, nothing is red.
- "Find the right size" (for a database "Ways to fix it", and past a limit "Make room
  for more") runs the engine for the smallest size that works, then adds
  about a third so it isn't left at its limit.
- **For a database it opens a list,** because there is more than one way: a bigger machine, more
  caching or read copies. What isn't enough stays in the list, under a line, and says why. It uses
  the same list as "Break it".
- **While designing, a card** has its logo, name and how it is set up.
- **While running, a card shows its whole run:** traffic against its limit as a dashed
  line, red above it. A queue shows how much is waiting. The future is dimmed. The time of
  the slowest 1% takes the place of the type, in the words the results use, and is never cut.
- **A component that loses copies** shows one red outline among its blocks, and says whether anyone
  has noticed. A worker with more copies than partitions says how many have nothing to do.
- **A component that adds copies** says so above its card as the run plays, with one block per
  copy, at a size that can be read at any zoom. The results tell the same story as timed
  steps that follow the player. A small +2 on the card was tried first, and nobody saw it.
- **When everything keeps up,** the next question is how much more it can take. "Find its
  limit" plays traffic climbing until something is full, stops there, and only then gives
  the answer. The list says what would run out next, and how much traffic reaches it.
- **No goals and no challenges.** "Set a goal" blamed the same component as the results do, and hid what
  broke behind "Misses your goal". Challenges would make a game of a tool for real designs. The questions
  above the run bar teach the same.
- **How the numbers are made** is a page of its own (`/numbers`). It leads with evidence: the same run
  worked out both ways, drawn over each other. What is off and what is left out is said as plainly.
- **"Break it"** is a word on the card's bar, not a sign, because breaking things is what a run is for. It
  opens the ways with a line on what each does: lose one copy, slow it down, take it down. The
  right-click menu and the settings have the same ones. Slow is amber and down is red.
- **Messages that pile up are a warning,** in the warm colour and never red, because nothing is lost
  yet. When a line did clear, or an outage cost nothing, the headline says so and why.
- **Traffic is chosen by its shape:** four drawings side by side, at one scale and with the
  size and timing that would be sent. The box is wide and low, so the design stays in view.
- **Another kind of traffic plays at once,** from just before it changes.
- **Groups** say how much comes in and the worst state inside. Their settings name the
  component to look at, then show how each one is doing. Taking one out moves it out of
  the box too, to the nearest clear place. **Links** say their
  protocol, share, retries and breaker. Dashed means the sender doesn't wait. Dotted means nothing goes through.
- **Notes** are coloured paper, so they are never taken for a component. They are as
  tall as their text, and boxes can be ticked without opening them.
- **A note has ten papers and eight text colours,** in one small window that shows each as it
  would look. Every text colour can be read on every paper. In the dark theme paper stays
  light but dimmer: dark paper was tried, and yellow and orange turned to mud.
- **A group has the same colours,** in the same window. It lies behind its cards, so it only
  takes a trace of the colour, and its name and edge carry it.
- **Quick actions** sit above a selection and in the right-click menu.
- **Copying takes the links** between what is copied, and a group with what is in it. What is
  pasted lands under the mouse, below anything already there, and works in another project too.
  Alt pulls out a copy: the original and its links stay where they are.
- **Arrange** only offers what makes sense for a selection. It uses the line most cards are on
  already, never puts one on another, and moves servers above each other as one. A group
  grows with what is in it, and what is beside it moves along.
- **When something can't be done** a line above the tools says why, and goes away by itself.
- **Comparing** has no button. After a change, the results card says "You changed" and turns
  its totals into a table with Before and Now. The player gets a dashed line for before.
- **A shared diagram** has no tools and no settings. It opens as a design too. People
  can run it, change the traffic and break things, in their own tab.
  **Make a copy** gives them what is on their screen, to change as their own.
- **The run bar has two halves.** Each has its words on the first line and what they belong to
  below: the time with the timeline, the traffic with its scale. How the traffic changes is
  chosen above the timeline, which draws that shape. There is no speed to choose:
  a run takes a minute, slows down by itself where it breaks, and can be dragged along.
- **Traffic is changed where it plays.** The run bar has a slider for how much is sent. Its
  scale starts at 0, halfway is half, and its numbers are written under it. It is green up to
  the most the design can take and red past it, found by running the engine with the same
  shape of traffic. The handle catches on that point and on where it started.
- The amount is next to it with what comes of it, "6K/s, 2.9% fail", and can be typed. Nothing
  floats over the design while dragging, the handle never waits for the design, and the
  headline keeps its width. With several clients it changes them together.
- On a small screen the same slider is in the traffic window. While something is taken down,
  or before a run gets to its break, there is no red part.
- **One suggestion at a time.** A design that began as a template has a line at the top of the run bar:
  a question, and a button that says what it does. Doing it by hand counts too. It is ticked
  once it has been seen in the run, and the next one takes its place. The answer is never
  written there, because the design can have changed: the run gives it. Closing it is for good.
- **The break is the big moment.** Until the run gets there the headline only says that all is
  fine. Then playing slows down, the card pulses and fills with red, and the damage travels
  back along the calls that fail to whoever sent them. What isn't touched steps back until it
  is over. A fix plays the other way, in green, with what it changed on the card.
- Each run shows it once. Going along the timeline or opening the results tells the answer at
  once. With reduced motion only colours change and things fade.
- Below 80% a card shows its logo, its name and one figure with a word for it, all drawn
  larger: "53% busy", "180/s lost", and "1K/s at most" before a run. Below 45% only the logo
  is left, and the card's colour still says how it is doing.

## The projects page

- **The project someone worked on last leads:** its name and the way into it on the left, and the
  design in the rest of the width, with traffic moving on its lines. It leaves room for a row
  of the others on the first screen. **New project** is the one solid
  button, because the last project also opens from its picture.
- **The others are cards.** Their traffic moves while someone points at them.
- **Examples are browsed, not listed:** a name with its logos on the left, one large picture and
  something to try on the right, in one box. The large names of the home page were tried here,
  and the user wanted this back. A new account gets them under an empty canvas with one question.
- Search is only there once there are more projects than can be seen at once.
- The traffic there is decoration, so it never comes with a number.
- An even grid was tried first. It was tidy and underwhelming: a page needs one thing that
  leads, and each part its own shape.

## Sign-in and sign-up

- **One panel on deep petrol, in both themes.** A bundle of lines bends behind it like the link in
  the logo, and small lights travel along them. They stand still with reduced motion. On a phone
  they are a band at the top, and the form is a sheet below it. The logo leads home.
- **Google first,** then email and password as one box, with the names inside the fields. The way
  to the other page is at the foot of the panel.
- **No diagrams here.** Four were tried beside, around and behind the form, and all were
  turned down. What people came for is the form. Pale curves in the corners looked dated.
- What went wrong is said in our own words, with what to do about it.
- **Never a dead button:** on a live site without the keys for Google or email, what needs them is
  hidden. While developing it is shown, and says so.
- A forgotten password gives the same answer for every address, so it never says who has an account.

## Account settings

- **Whose account it is on the left,** on the same petrol, and rows on the right. A row says what
  something is now and has one button. Its fields open in place, one row at a time.
- A new email and deleting the account ask for the password, for a computer that was left open.
- Deleting names what goes, and keeping it is the main button.

## Privacy

- **One table answers it:** in your browser, or on our server, for each way to use the app. The
  server's side has the darker ground. On a phone each way is a block with both sides below it.
- Only what the code does. It is linked from the footer and from "Create your account".

## The home page

- **The app is the first screen.** The canvas fills it, with the headline on top and a real
  system already running below. It breaks by itself, and one button fixes it.
- This is the only place a run starts without being asked for. With reduced motion it opens
  paused, at the moment things break.
- **Open this one** goes on with that system in the canvas, with everything that was changed on
  this page. It opens as a design, like any other, and keeps its traffic for the next run.
- A framed demo that waited for Run was tried first. It looked like any product page.
- **The headline is one line as wide as the page,** and the diagram starts at the same edge. What
  broke is written on the canvas, in the corner the diagram leaves empty, under the calls that
  fail. As a card beside the headline it was far from what it was about.
- **All of it fits on the screen,** the run bar too. A phone gets a system of four cards, close
  together, so they can be read, and what broke is the first line of the run bar.
- **Each part below has its own ground:** real systems on white, the components on the canvas
  like pieces on a table, and the end on deep petrol, the only place it is used.

## Without an account

- **Start designing opens the canvas,** not a form. Everything works except what has to live
  in an account: earlier versions and own templates. Those say why and offer one.
- **Sharing without an account** puts the whole design in the link, after the "#", so no server ever
  sees it. The window says what that means: later changes aren't in it, and it can't be taken back.
  An account gives a short link that does both. A link too long for some chat apps says so.
- The status says "Saved in this browser", so nobody thinks it is anywhere else.
- **One design at a time.** Starting another shows the one it would erase, with keeping it as
  the main button. An example nobody changed is replaced without asking.
- Signing in opens the same design as a project. If it came in on the projects page, a line
  says so, because on a shared computer it may be someone else's.

## Getting around

- **The logo always goes home,** on every page and while one is loading. It is never a menu.
- **The top right says who you are.** The home page writes the name, because nothing else
  there does. Signed out, it offers to sign in.
- **The theme follows the device** until someone switches. One button goes between light and
  dark, beside the account. On a phone the project menu has it. Sign-in pages have none.
- **The project's name and whether it is saved are one block** beside the logo. The project
  menu is part of it, because everything in there is about that project.
- **Run is the only solid button at the top.** Export and Share are quiet, and the account
  stands apart. Nothing moves when Run becomes Stop.
- Signing out leads home. Signing in leads back to where you were.

## Nothing there, not yet, and broken

- **The number is the page.** A huge 404 or 500 built from real parts with traffic in it.
  Its parts can be dragged, and a click takes one down. One sentence and a way out follow.
- A 500 opens with one part already down. It offers to try again and shows an error code.
- Three small cards with a broken line were tried first. They looked like any other page.
- **Loading** keeps the frame of the page, and says so only after 0.4 s.
- **An empty canvas** asks what you are designing and offers three examples. They are small
  systems on large cards, so their logos can be recognised. It has no second Add button.
- **Templates are looked at one at a time,** like the examples on the projects page: names and
  logos on one side, and on the other a picture large enough to read. Your own come first.
  A grid of small pictures was tried, and nobody could tell them apart.
- On a canvas with a design a template offers two ways, "Replace my design" and "Add beside it". Nothing
  warns or asks again, because undo brings the old one back.

Scrollbars are thin, float over the content and show only while in use. Lists fade where
there is more to see.

Type is Geist. Petrol is traffic and actions, with its own step for charts, and the greys lean
the same way. Everything calm is cool, so amber (waiting or nearly full) and red (lost) are the
only warm things the interface says. Blue on blue-grey was used before and looked like any tool.

**The logo** is two cards and the link between them, which turns its corner like a link on the
canvas. Together they are an L. Before it, an L that was also a chart was used for a day.
Soft tints behind logos show the kind of component.

## What we learned

The first rounds drew each component as a machine, a glass, a swarm or a building. They
competed with the diagram, so they were removed. The purpose is to see what breaks, and
the interface should not need explaining.

A later round only tidied inside each area, and the page got emptier, not better. Where
things sit on the whole page comes before the polish of any part.
