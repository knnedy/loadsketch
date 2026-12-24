# Design direction

- **Status:** proposed, round 1. See it at `/design` with `pnpm dev`. Three other
  concepts are at `/design2`. This file is rewritten once one is chosen.

## The idea

**Every component is a small working machine you can look inside.** A diagram tool draws
a database as a box with a logo. Here you see its slots, which are busy, and the line of
requests waiting in front. People learn why a system slows down by watching it happen.

The interface around the machines stays quiet. It has no accent colour of its own.

## Machines

| Machine | Shows |
|---|---|
| Workers (servers, databases) | One square per request it can work on at once, and the waiting line |
| Cache | Hits lighting up, and the share it answers itself |
| Load balancer | Requests dealt out to each lane |
| Queue | Messages stacking up |
| Outside service | Calls going out. It has no limit in the model |
| Traffic | Recent traffic as bars |

Slots, load, waiting, hit share and loss come from the engine. Which square lights up
and how fast is decoration. Above 45 slots the drawing shows a sample. Every fact a
machine shows is also written as text.

## Colour

Colour means heat, never category. Components are told apart by icon and name.

| Colour | Meaning |
|---|---|
| Pale light | Working normally |
| Amber | 85% load or more, or requests are waiting |
| Red | Requests are being lost |
| Graphite or porcelain | Everything else |

Dark is the default. In light mode the machine screens stay dark, so heat reads the same.
Amber and red always come with words, such as "Losing 180/s".

## Type

Host Grotesk, one family, with tabular figures. Medium weight for headings and values,
regular for the rest. Monospace is only for code.

## Layout

- The canvas is the page. Tools float on it: add and edit on the left, the run at the
  bottom, settings on the right only when something is selected.
- The answer comes first, as a sentence at the top left: what breaks and when. Next to it
  are the two useful actions, "Show me" and "Find a fix".
- The run is a timeline you can drag. Losses are visible on it before you press play.

## Motion

- Requests move along the links while a run plays. Refused ones turn red and fall away.
- Presses respond in 140 ms. Panels open from their trigger. Keyboard actions never
  animate.
- Machines draw at 30 frames a second, and stop when paused or off screen.
- With reduced motion, everything stands still and only values change.
