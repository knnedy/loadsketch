// The colours of notes and groups, and of the text on them. What they look like
// is in `src/components/colours.css`. A design stores a colour as its `key`.
export const papers = [
  { id: "white", name: "White", key: "#FFFFFF" },
  { id: "grey", name: "Grey", key: "#9AA5A8" },
  { id: "yellow", name: "Yellow", key: "#F2CC3D" },
  { id: "orange", name: "Orange", key: "#E8A93D" },
  { id: "coral", name: "Coral", key: "#EF8468" },
  { id: "pink", name: "Pink", key: "#E85D9E" },
  { id: "purple", name: "Purple", key: "#9B7FE8" },
  { id: "blue", name: "Blue", key: "#5A89E8" },
  { id: "teal", name: "Teal", key: "#4FD1D9" },
  { id: "green", name: "Green", key: "#3DDC84" },
] as const;

export const inks = [
  { id: "matching", name: "Matching" },
  { id: "black", name: "Black" },
  { id: "red", name: "Red" },
  { id: "brown", name: "Brown" },
  { id: "green", name: "Green" },
  { id: "blue", name: "Blue" },
  { id: "purple", name: "Purple" },
  { id: "pink", name: "Pink" },
] as const;

export type Paper = (typeof papers)[number];
export type InkId = (typeof inks)[number]["id"];

const keys = Object.fromEntries(papers.map(({ id, key }) => [id, key])) as Record<Paper["id"], string>;

export const NOTE_COLOR = keys.yellow;
// New groups take these in turn, so two beside each other can be told apart.
export const GROUP_COLORS = [keys.blue, keys.purple, keys.green, keys.orange, keys.teal, keys.pink];

const channels = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function distance(one: string, two: string) {
  const other = channels(two);
  return channels(one).reduce((sum, value, i) => sum + (value - other[i]) ** 2, 0);
}

// A colour from a file made elsewhere gets the paper closest to it.
export function paperOf(color: string): Paper {
  return papers.reduce((best, paper) =>
    distance(color, paper.key) < distance(color, best.key) ? paper : best,
  );
}

// Matching is what it has when nothing was chosen, so it isn't stored.
export const inkOf = (value: unknown): InkId =>
  inks.find(({ id }) => id === value)?.id ?? "matching";
