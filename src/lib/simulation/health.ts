import type { Check, SimEdge, SimGraph, SimNode } from "./types";

// A load balancer keeps checking its servers. When one is down the others get its
// requests, once enough checks have failed. See docs/adr/0002.
export const CHECKS = {
  takesOver: false,
  // How long that takes on average, and how long until it is used again.
  noticeS: 7.5,
  returnS: 7.5,
};

export const takesOver = (node: SimNode) =>
  node.takesOver && node.fanout === "split" && node.role === "service";

// The links of each load balancer that has another server to choose.
export function watchedIn({ nodes, edges }: SimGraph) {
  return nodes
    .filter(takesOver)
    .map((node) => ({
      node,
      edges: edges.filter(({ source, share }) => source === node.id && share > 0),
    }))
    .filter((watched) => watched.edges.length > 1);
}

// One tick of checking. It changes its mind once a server has been different from
// what it thinks for long enough.
export function check(before: Check | undefined, down: boolean, node: SimNode, tickS: number): Check {
  const { out, ticks } = before ?? { out: false, ticks: 0 };
  if (down === out) return { out, ticks: 0 };
  const seconds = out ? node.returnS : node.noticeS;
  return ticks >= Math.round(seconds / tickS)
    ? { out: !out, ticks: 0 }
    : { out, ticks: ticks + 1 };
}

// Who gets which part of the requests. When every server is out it uses them all,
// like AWS does, and there is nothing to say.
export function sharedAmong(edges: SimEdge[], isOut: (edge: SimEdge) => boolean) {
  const left = edges.filter((edge) => !isOut(edge));
  if (left.length === 0 || left.length === edges.length) return null;
  const weight = left.reduce((sum, { share }) => sum + share, 0);
  return new Map(
    edges.map((edge) => [edge.id, isOut(edge) ? 0 : edge.share / weight]),
  );
}
