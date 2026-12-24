# Design direction

- **Status:** proposed. See it at `/design` with `pnpm dev`.

## The idea

A landscape with faults. The name describes the interface:

- **Load is terrain.** Contour lines rise around busy components. A ring marks a real
  level of load, so hot spots are readable from any zoom.
- **Failure is a fault.** A component that sheds requests cracks and one side slips.
  Nothing else in the product uses this shape.

Everything else stays quiet so these two can speak.

## Colour

Colour means health, never category. Components are told apart by icon and name.

| Role | Meaning |
|---|---|
| Water (blue) | Traffic that is flowing, selection, the Run button |
| Ochre | Under strain: 70% load or more, throttled or waiting |
| Vermilion | Failing: requests are being lost |
| Ink and stone | Everything else |

Light is a pale mineral grey, dark is deep petrol, not black. Health is never shown by
colour alone: strain has a label and failure has the crack.

## Type

Archivo, one variable family. Wide and heavy for headlines, normal for the interface,
with tabular figures for numbers. Monospace is only for code.

## Layout

The workspace is docked, not floating: components left, findings right, and the run
timeline across the bottom. The canvas keeps the rest.

## Motion

- Traffic moves constantly and linearly, at the speed of the run.
- A fault slips once, in 260 ms, when a component starts failing.
- Presses respond in 120 ms. Menus open in 160 ms from their trigger.
- Keyboard actions never animate.
- With reduced motion, traffic stands still and faults appear without sliding.
