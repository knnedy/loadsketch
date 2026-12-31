import type { SimEdge, SimNode } from "./types";
import type { Serve } from "./waiting-line";

// How a queue hands messages to its readers. A reader is given only what it
// has room for, and the queue keeps the rest.
export interface Handover {
  serve: Serve;
  // How many more messages fit this tick, beyond `held`, without refusing any.
  space: (held: number) => number;
  // What each reader is given, once `serve` has run.
  given: (served: number) => { edge: SimEdge; volume: number }[];
  // Messages each reader still needs, when every reader gets all of them.
  behind: () => { edge: SimEdge; messages: number }[];
}

// How many messages are behind the requests a reader got.
export const messagesIn = (volume: number, edge: SimEdge, node: SimNode) => {
  const each = (node.fanout === "split" ? 1 : edge.share) * (1 - node.hitRatio);
  return each > 0 ? volume / each : 0;
};

// Splits an amount by weight. What one can't take goes to the others.
export function shareOut(
  amount: number,
  parties: { weight: number; room: number }[],
): number[] {
  const given = parties.map(() => 0);
  let left = amount;
  let open = parties.map((_, i) => i).filter((i) => parties[i].weight > 0);
  while (open.length > 0) {
    const total = open.reduce((sum, i) => sum + parties[i].weight, 0);
    const part = (i: number) => (left * parties[i].weight) / total;
    const full = open.filter((i) => parties[i].room < part(i));
    if (full.length === 0) {
      for (const i of open) given[i] = part(i);
      break;
    }
    for (const i of full) given[i] = parties[i].room;
    for (const i of full) left -= parties[i].room;
    open = open.filter((i) => !full.includes(i));
  }
  return given;
}

// `budget` is the most messages the queue itself can move this tick, `room`
// the most requests a reader can take, and `behind` where each reader was.
export function planHandover(
  node: SimNode,
  edges: SimEdge[],
  budget: number,
  room: (edge: SimEdge) => number,
  behind: Record<string, number>,
): Handover {
  const kept = 1 - node.hitRatio;
  const messages = (volume: number, each: number) =>
    each > 0 ? volume / each : Infinity;

  if (node.fanout === "split") {
    const parties = edges.map((edge) => ({
      weight: edge.share,
      room: messages(room(edge), kept),
    }));
    const most = Math.min(
      budget,
      parties.reduce((sum, party) => sum + party.room, 0),
    );
    return {
      serve: (held, arrivals) => Math.min(held + arrivals, most),
      space: (held) => node.buffer + most - held,
      given: (served) =>
        shareOut(served, parties).map((amount, i) => ({
          edge: edges[i],
          volume: amount * kept,
        })),
      behind: () => [],
    };
  }

  // Every reader gets every message, so a message stays until the slowest
  // has it. Each reader is a place in that line.
  const readers = edges.map((edge) => ({
    edge,
    each: edge.share * kept,
    most: Math.min(budget, messages(room(edge), edge.share * kept)),
    before: behind[edge.id] ?? 0,
    taken: 0,
    after: 0,
  }));
  return {
    serve: (held, arrivals) => {
      let longest = 0;
      for (const reader of readers) {
        const before = Math.min(reader.before, held);
        const wanted = before + arrivals;
        reader.taken = Math.min(wanted, reader.most);
        reader.after = wanted - reader.taken;
        longest = Math.max(longest, reader.after);
        reader.after = Math.min(reader.after, Math.max(node.buffer, before - reader.taken));
      }
      return Math.max(0, held + arrivals - longest);
    },
    space: (held) =>
      Math.min(
        ...readers.map(
          ({ before, most }) => node.buffer + most - Math.min(before, held),
        ),
      ),
    given: () =>
      readers.map(({ edge, each, taken }) => ({ edge, volume: taken * each })),
    behind: () =>
      readers.map(({ edge, after }) => ({ edge, messages: after })),
  };
}
