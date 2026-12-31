import type { SimEdge, SimNode } from "./types";

// Trying again asks for the same thing. What a cache didn't have it still doesn't
// have, and a call that was needed is needed again. See docs/adr/0002.

// The kind a request is at what it calls, "any" where that isn't told apart, and
// null when it doesn't need the call.
export type Call = number | "any" | null;

// One way a request can go from a component on. `is` says which facts hold for it.
// A fact that never came up is left out.
export interface Kind {
  is: (boolean | undefined)[];
  // The cache itself answers.
  hit: boolean;
  calls: Call[];
}

// What is told apart about the requests that reach a component.
export interface Followed {
  // "The cache has it" and "it needs that call", here and further on.
  facts: string[];
  own: number;
  // By link: the fact that it is needed, and where the facts further on are here.
  needs: Map<string, number>;
  below: Map<string, number[]>;
  edges: SimEdge[];
  kinds: Kind[];
}

// More would take too long. The calls after that aren't told apart, so there every
// attempt counts as a new request.
const MOST_KINDS = 24;

const merged = (a: Kind["is"], b: Kind["is"]) => {
  const is = [...a];
  for (let i = 0; i < b.length; i++) {
    if (b[i] === undefined) continue;
    if (is[i] !== undefined && is[i] !== b[i]) return null;
    is[i] = b[i];
  }
  return is;
};

// `edges` are the calls it waits for. Null when nothing needs to be told apart.
export function follow(node: SimNode, edges: SimEdge[], followed: ReadonlyMap<string, Followed>): Followed | null {
  const facts: string[] = [];
  const indexOf = (fact: string) => {
    const at = facts.indexOf(fact);
    return at >= 0 ? at : facts.push(fact) - 1;
  };
  const splits = node.fanout === "split";
  const any = (kind: Kind): Kind => ({ ...kind, calls: [...kind.calls, "any"] });
  const own = node.hitRatio > 0 && edges.length > 0 ? indexOf(`${node.id}?`) : -1;
  const needs = new Map<string, number>();
  const below = new Map<string, number[]>();
  let kinds: Kind[] = [{ is: [], hit: false, calls: [] }];
  for (const edge of edges) {
    const target = followed.get(edge.target);
    const ways = (target?.kinds.length ?? 1) + Number(!splits && edge.share < 1);
    if (!splits && kinds.length * ways > MOST_KINDS) {
      kinds = kinds.map(any);
      continue;
    }
    // Whichever server a load balancer picks, the request is the same.
    const here = (target?.facts ?? []).map((fact) => indexOf(splits ? fact : `${edge.target}/${fact}`));
    below.set(edge.id, here);
    const each = (target?.kinds ?? [null]).map((kind, call) => {
      const is: Kind["is"] = [];
      kind?.is.forEach((holds, i) => (is[here[i]] = holds));
      return { is, call: call as Call };
    });
    if (!splits && edge.share < 1) {
      const need = indexOf(`${edge.target}!`);
      needs.set(edge.id, need);
      for (const way of each) way.is[need] = true;
      const without: Kind["is"] = [];
      without[need] = false;
      each.push({ is: without, call: null });
    }
    kinds = kinds.flatMap((kind) =>
      each.flatMap((way) => {
        const is = merged(kind.is, way.is);
        return is ? [{ is, hit: false, calls: [...kind.calls, way.call] }] : [];
      }),
    );
    if (kinds.length > MOST_KINDS) return null;
  }
  if (facts.length === 0) return null;
  if (own >= 0) {
    for (const kind of kinds) kind.is[own] = false;
    const is: Kind["is"] = [];
    is[own] = true;
    kinds.unshift({ is, hit: true, calls: [] });
  }
  return { facts, own, needs, below, edges, kinds };
}

// How often each fact holds for new requests, and how many times as often it does
// for these. Left out, they are all new.
export type Usual = number[];
export type More = number[] | undefined;

export const holds = (usual: number, more: number | undefined) =>
  Math.min(1, usual * (more ?? 1));

// The part of the requests that is of each kind. Adds up to 1.
export function partsOf({ kinds }: Followed, usual: Usual, more: More): number[] {
  const parts: number[] = new Array(kinds.length);
  for (let k = 0; k < kinds.length; k++) {
    const { is } = kinds[k];
    let part = 1;
    for (let i = 0; i < is.length && part > 0; i++) {
      if (is[i] === undefined) continue;
      const often = holds(usual[i], more?.[i]);
      part *= is[i] ? often : 1 - often;
    }
    parts[k] = part;
  }
  return parts;
}

// What is known about the requests that failed, from how often each kind does.
export function failedOf({ kinds, facts }: Followed, usual: Usual, more: More, parts: number[], fails: number[]): More {
  let all = 0;
  for (let k = 0; k < parts.length; k++) all += parts[k] * fails[k];
  if (!(all > 0)) return undefined;
  const left: number[] = new Array(facts.length).fill(0);
  for (let k = 0; k < kinds.length; k++) {
    const failed = parts[k] * fails[k];
    if (!(failed > 0)) continue;
    const { is } = kinds[k];
    for (let i = 0; i < left.length; i++) {
      left[i] += is[i] === undefined ? failed * holds(usual[i], more?.[i]) : is[i] ? failed : 0;
    }
  }
  for (let i = 0; i < left.length; i++) left[i] = usual[i] > 0 ? left[i] / all / usual[i] : 1;
  return left;
}

// Requests that come together. The new ones and those tried again stay apart: after
// a cache, nearly all that is left can be ones it has already missed.
export interface Group {
  part: number;
  more: More;
}

export class Mix {
  private fresh = 0;
  private again = 0;
  private sums: number[] = [];

  add(volume: number, more: More) {
    if (!(volume > 0)) return;
    if (!more) {
      this.fresh += volume;
      return;
    }
    this.again += volume;
    more.forEach((times, i) => (this.sums[i] = (this.sums[i] ?? 0) + volume * times));
  }

  // The parts add up to 1.
  get groups(): Group[] {
    const { fresh, again, sums } = this;
    if (!(again > 0)) return ALL_NEW;
    const repeated = { part: again / (fresh + again), more: sums.map((sum) => sum / again) };
    return fresh > 0 ? [{ part: fresh / (fresh + again), more: undefined }, repeated] : [repeated];
  }
}

export const ALL_NEW: Group[] = [{ part: 1, more: undefined }];

// The kinds of several groups together.
export function partsIn(at: Followed, usual: Usual, groups: Group[]): number[] {
  if (groups.length === 1) return partsOf(at, usual, groups[0].more);
  const all: number[] = new Array(at.kinds.length).fill(0);
  for (const { part, more } of groups) {
    partsOf(at, usual, more).forEach((share, k) => (all[k] += part * share));
  }
  return all;
}

// The same knowledge for another server behind a load balancer.
export const knownAt = (more: More, from: Followed | undefined, to: Followed | undefined): More =>
  more && from && to
    ? to.facts.map((fact) => {
        const at = from.facts.indexOf(fact);
        return at >= 0 ? more[at] : 1;
      })
    : undefined;
