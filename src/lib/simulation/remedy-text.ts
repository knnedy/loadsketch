import { MOST_READERS, type Remedy } from "./remedies";
import type { SimNode } from "./types";

interface About {
  node: SimNode;
  nameOf: (id: string) => string;
  // It has a limit for the account, and no machines to choose.
  hosted?: boolean;
  // One file on one machine.
  alone?: boolean;
  // What has to grow with it, and what is in the way when it isn't enough.
  along?: string[];
  stuck?: string;
}

const number = (value: number) => value.toLocaleString("en");
const share = (part: number) => `${Math.round(part * 100)}%`;

export const isEnough = (remedy: Remedy) =>
  (remedy.kind === "machine" ? remedy.size : remedy.kind === "copies" ? remedy.count : remedy.hits) !== null;

// What a choice is called, and what it does or why it isn't enough.
export function remedyText(remedy: Remedy, about: About): { label: string; says: string } {
  const { along = [], stuck, node, alone, nameOf } = about;
  const { label, says } = textOf(remedy, about);
  if (isEnough(remedy)) {
    const others = along.length > 1 ? `${along.length} others grow` : `${along[0]} grows`;
    return { label, says: along.length ? `${says} ${others} with it.` : says };
  }
  // Something else is in the way by then, so its own size says nothing.
  const next = stuck && stuck !== node.id && !(alone && remedy.kind === "copies");
  return { label, says: next ? `Not enough by itself. After that, ${nameOf(stuck)} is in the way.` : says };
}

function textOf(remedy: Remedy, { node, nameOf, hosted, alone, along }: About): { label: string; says: string } {
  if (remedy.kind === "machine") {
    const { key, size } = remedy;
    const label = hosted ? "A higher limit" : "A bigger machine";
    if (size === null) return { label, says: "Not enough, whatever its size." };
    const [now, was] = [number(size), number(node[key])];
    const does = key === "atOnce" ? `Takes ${now} at once, was ${was}.` : `Handles ${now}/s, was ${was}/s.`;
    const rest = hosted ? " You ask the provider for it." : along?.length ? "" : " Nothing else has to change.";
    return { label, says: does + rest };
  }
  if (remedy.kind === "copies") {
    const { count, writes } = remedy;
    const label = node.oneWriter ? "Read copies" : "More copies";
    if (alone) return { label, says: "Not possible. It is one file on one machine." };
    if (count !== null) {
      const more = count - node.instances;
      return node.oneWriter
        ? { label, says: `${number(more)} more, for reading only. They can be a moment behind.` }
        : { label, says: `${number(count)} copies, was ${number(node.instances)}. They share all the work.` };
    }
    if (!node.oneWriter) return { label, says: "Not enough, however many there are." };
    return {
      label,
      says:
        writes >= 0.1
          ? `Not enough. ${share(writes)} of what it gets writes, and every copy has to do all of that.`
          : `Not enough, even with ${MOST_READERS} of them.`,
    };
  }
  const isNew = remedy.kind === "cache";
  const label = isNew ? "A cache in front of it" : "More caching";
  const name = isNew ? "Redis" : nameOf(remedy.cache);
  if (remedy.hits !== null) {
    const was = isNew ? "" : `, was ${share(remedy.was)}`;
    return { label, says: `${name} answers ${share(remedy.hits)} itself${was}. Answers can be a little old.` };
  }
  if (remedy.most < 0.02) return { label, says: "No use here. It is asked to store things, not to look them up." };
  return {
    label,
    says: `Not enough, even if ${name} answers nearly all the reading. The writing still gets here.`,
  };
}
