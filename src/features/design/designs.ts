export const designIds = [
  "clean",
  "meter",
  "icons",
  "sidebar",
  "colour",
] as const;
export type DesignId = (typeof designIds)[number];

export interface Design {
  name: string;
  idea: string;
  controls: string;
  good: string;
  weak: string;
  // Size of a component on the canvas, and the free space between them.
  node: { width: number; height: number };
  gap: { x: number; y: number };
  curve: "step" | "bezier";
  dots: boolean;
}

export const designs: Record<DesignId, Design> = {
  clean: {
    name: "Clean",
    idea: "Your design with the noise taken out. One thin bar shows how busy a component is.",
    controls: "Name and share on top, everything else in one bar at the bottom.",
    good: "Closest to what you have, and the easiest to grow.",
    weak: "The least distinctive of the five.",
    node: { width: 188, height: 84 },
    gap: { x: 68, y: 64 },
    curve: "step",
    dots: true,
  },
  meter: {
    name: "Meter",
    idea: "The card itself fills up as it gets busy. There is nothing else to read.",
    controls: "One toolbar on top. Settings open right under the component.",
    good: "Smallest cards, so large systems fit on screen.",
    weak: "Less room on the card for extra details later.",
    node: { width: 232, height: 52 },
    gap: { x: 48, y: 72 },
    curve: "bezier",
    dots: false,
  },
  icons: {
    name: "Icons",
    idea: "Components are app icons. The ring around each one shows how busy it is.",
    controls: "A dock to add things, and a video-style bar to move through time.",
    good: "You recognise a system by its logos before reading anything.",
    weak: "Weaker for components that have no well-known logo.",
    node: { width: 84, height: 84 },
    gap: { x: 124, y: 124 },
    curve: "bezier",
    dots: false,
  },
  sidebar: {
    name: "Sidebar",
    idea: "The diagram stays plain. A list next to it holds the numbers.",
    controls: "Everything is in one column on the left. The canvas has no buttons on it.",
    good: "Best for reading and comparing exact numbers.",
    weak: "You look back and forth between the list and the diagram.",
    node: { width: 156, height: 44 },
    gap: { x: 64, y: 76 },
    curve: "step",
    dots: false,
  },
  colour: {
    name: "Colour",
    idea: "Each kind of component has its own soft colour. A problem turns the card solid.",
    controls: "A palette on the left to add things, and a small player at the bottom.",
    good: "Friendliest for learners. You see what is a database and what is a cache.",
    weak: "The most colour on screen, even when all is well.",
    node: { width: 172, height: 88 },
    gap: { x: 72, y: 60 },
    curve: "bezier",
    dots: true,
  },
};

export const isDesignId = (value: string): value is DesignId =>
  (designIds as readonly string[]).includes(value);
