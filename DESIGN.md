# Design direction

- **Status:** proposed. Five designs are at `/design` with `pnpm dev`. This file is
  rewritten once one is chosen.

## What we learned

The first rounds drew each component as a machine, a glass, a swarm or a building. They
competed with the diagram, so they were removed. The purpose is to see what breaks, and
the interface should not need explaining.

## Rules all five share

1. **Ordinary cards and lines.** A component is a logo, a name and one value.
2. **One way to show load** in each design: a bar, a filled card, a ring, a list or a
   solid card.
3. **Colour is for health.** Green or soft is fine, amber is 85% load or requests
   waiting, red is requests lost. Amber and red always come with words. Only Colour also
   uses colour for the kind of component, and none of those are red or amber.
4. **The answer is one sentence** near the top: what breaks and when. Click it to go
   there.
5. **One setting first.** Selecting a component shows what arrives, its status and how
   much it can handle. "Find the right size" runs the engine to find a capacity that
   loses nothing.
6. **Few controls.** Add, play, time, spike, share. Connection points appear on hover.
7. **Little motion.** Dots on the lines while playing, or line width in Meter. Reduced
   motion turns it off.

## The five

| Design | Shows load as | Controls | Type |
|---|---|---|---|
| Clean | Thin bar on the card | One bar at the bottom | Geist |
| Meter | The card fills up | One toolbar on top, settings under the component | Hanken Grotesk |
| Icons | Ring around a logo | Dock and a video-style time bar | Figtree |
| Sidebar | A list beside the diagram | One column on the left | Instrument Sans |
| Colour | Soft colour per kind, solid when in trouble | Palette on the left, small player | Onest |

Each has light and dark. Tokens are in `src/features/design/designs.css`, and
`tokens.test.ts` checks that text is readable.
