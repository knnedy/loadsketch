// Digits drawn as small systems: where the parts go, and what feeds what.
interface Digit {
  parts: [x: number, y: number][];
  links: [from: number, to: number][];
  // Where traffic comes in.
  starts: number[];
}

const W = 230;
const H = 340;

const digits: Record<string, Digit> = {
  "0": {
    parts: [[0, 0], [W, 0], [W, H / 2], [W, H], [0, H], [0, H / 2]],
    links: [[0, 1], [1, 2], [2, 3], [0, 5], [5, 4], [4, 3]],
    starts: [0],
  },
  "4": {
    parts: [[0, 0], [0, 205], [W, 205], [W, 0], [W, H]],
    links: [[0, 1], [1, 2], [3, 2], [2, 4]],
    starts: [0, 3],
  },
  "5": {
    parts: [[W, 0], [0, 0], [0, 155], [W, 155], [W, H], [0, H]],
    links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]],
    starts: [0],
  },
};

export const DIGIT = { width: W, height: H, gap: 165 };

export interface NumeralSystem {
  parts: { x: number; y: number }[];
  links: { from: number; to: number }[];
  starts: number[];
}

export function systemOf(text: string): NumeralSystem {
  const system: NumeralSystem = { parts: [], links: [], starts: [] };
  [...text].forEach((character, i) => {
    const { parts, links, starts } = digits[character];
    const first = system.parts.length;
    const left = i * (W + DIGIT.gap);
    system.parts.push(...parts.map(([x, y]) => ({ x: x + left, y })));
    system.links.push(...links.map(([from, to]) => ({ from: from + first, to: to + first })));
    system.starts.push(...starts.map((start) => start + first));
  });
  return system;
}

export type LinkState = "flows" | "lost" | "idle";

// Traffic runs from the starts through every part that is up.
export function linkStates(
  { links, starts }: NumeralSystem,
  down: ReadonlySet<number>,
): LinkState[] {
  const reached = new Set<number>();
  const next = starts.filter((part) => !down.has(part));
  while (next.length) {
    const part = next.pop()!;
    if (reached.has(part)) continue;
    reached.add(part);
    for (const { from, to } of links) if (from === part && !down.has(to)) next.push(to);
  }
  return links.map(({ from, to }) =>
    !reached.has(from) ? "idle" : down.has(to) ? "lost" : "flows",
  );
}
