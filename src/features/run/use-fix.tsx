"use client";

import { CopyPlus, Layers, RefreshCw, RefreshCwOff, Server } from "lucide-react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import type { NodeConfigPatch } from "@/features/diagram/store/types";
import { componentCatalog } from "@/lib/catalog/components";
import { mostCopies, scales } from "@/lib/simulation/autoscale";
import { RETRY_LIMIT } from "@/lib/simulation/fewer-retries";
import { roomToTry } from "@/lib/simulation/limits";
import { addsCopies, isHosted, profileFor } from "@/lib/simulation/profiles";
import { sizesToTry, type SizeKey } from "@/lib/simulation/recording";
import { NEW_CACHE, type Remedy } from "@/lib/simulation/remedies";
import { isEnough, remedyText } from "@/lib/simulation/remedy-text";
import { isPart } from "@/lib/topology/kinds";
import type { SimNode } from "@/lib/simulation/types";
import type { TopologyNodeData } from "@/lib/topology/types";
import type { Choice } from "./components/choice-list";
import type { Setup } from "./recorder/jobs";
import { inputTextOf, useRecorder, useRunApi } from "./run-provider";
import { growthOf, nameIn, partitionsFor, UNITS, wasNow, type Growth } from "./use-run-actions";

const icons = { machine: <Server />, caching: <Layers />, cache: <Layers />, copies: <CopyPlus />, limit: <RefreshCw />, stop: <RefreshCwOff /> };
// Where a bigger one is only one of the ways, and the choice is not ours.
export const hasWays = ({ componentId, category }: TopologyNodeData) =>
  profileFor(componentId, category).preset === "database";
const percent = (part: number) => `${Math.round(part * 100)}%`;

// Finds the size at which a component keeps up, and sets it. For a database there
// is more than one way, and those come back to choose from.
export function useFix() {
  const { edit, putBefore } = useDiagram();
  const topology = useTopologyStoreApi();
  const store = useRunApi();
  const recorder = useRecorder();

  const parts = () => topology.getState().nodes.filter(isPart);
  const configOf = (id: string) => store.getState().graph.nodes.find((node) => node.id === id);
  const say = (text: string, says?: Map<string, string>) =>
    store.getState().setMessage({ text, changed: !!says, input: inputTextOf(topology), says });

  const resize = (id: string, key: SizeKey, found: number, more: Growth[]) => {
    const { graph } = store.getState();
    const config = configOf(id);
    if (!config) return;
    // It may have enough copies already, that only miss partitions.
    const enough = key === "instances" && found <= config.instances;
    const size = enough ? config.instances : found;
    const names = nameIn(parts());
    const copiesNow = key === "instances" || key === "maxInstances" ? { [key]: size } : {};
    const along = [...partitionsFor(graph, id, copiesNow, names), ...more];
    const patch: NodeConfigPatch = {
      [key]: size,
      ...(key === "instances" && scales(config) && { maxInstances: Math.max(size, mostCopies(config)) }),
    };
    edit(`fix:${id}`, () =>
      topology.getState().updateNodeConfigs(
        new Map<string, NodeConfigPatch>([
          ...(enough ? [] : [[id, patch] as const]),
          ...along.map((item) => [item.id, item.patch] as const),
        ]),
      ),
    );
    const others = along.map((item) => [item.id, item.short] as const);
    if (enough) return say(along.map(({ text }) => text).join(" "), new Map(others));
    const [old, next] = [config[key], size].map((n) => n.toLocaleString("en"));
    const each = config.instances > 1 ? " per copy" : "";
    const does =
      key === "capacity"
        ? `handles ${next}/s${each}, was ${old}/s`
        : key === "atOnce"
          ? `takes ${next} at once${each}, was ${old}`
          : key === "maxInstances"
            ? `grows to ${next} copies at most, was ${old}`
            : scales(config)
              ? `starts with ${next} copies, was ${old}, so it doesn't have to wait for new ones`
              : `runs ${next} copies, was ${old}`;
    say(
      `${names(id)} now ${does}. That leaves some room.${along.map(({ text }) => ` ${text}`).join("")}`,
      new Map([[id, wasNow(old, next, UNITS[key])], ...others]),
    );
  };

  const cacheMore = (id: string, remedy: Extract<Remedy, { kind: "cache" | "caching" }>, more: Growth[]) => {
    const { hits } = remedy;
    if (hits === null) return;
    const patches = more.map((item) => [item.id, item.patch] as const);
    const others = more.map((item) => [item.id, item.short] as const);
    const also = more.map(({ text }) => ` ${text}`).join("");
    if (remedy.kind === "caching") {
      const [was, now] = [percent(remedy.was), percent(hits)];
      edit(`fix:${id}`, () => topology.getState().updateNodeConfigs(new Map<string, NodeConfigPatch>([[remedy.cache, { hitRatio: hits }], ...patches])));
      return say(
        `${nameIn(parts())(remedy.cache)} now answers ${now} itself, was ${was}.${also}`,
        new Map([[remedy.cache, `${was}, now ${now}`], ...others]),
      );
    }
    const component = componentCatalog.find((item) => item.id === NEW_CACHE.componentId)!;
    const usual = profileFor(component.id, component.category).defaults.hitRatio;
    const name = nameIn(parts())(id);
    let added = "";
    edit(`fix:${id}`, () => {
      added = putBefore(component, id, remedy.links, hits === usual ? {} : { hitRatio: hits });
    });
    if (more.length) edit(`fix:${id}`, () => topology.getState().updateNodeConfigs(new Map(patches)));
    say(
      `${component.label} now answers ${percent(hits)} before it gets to ${name}.${also}`,
      new Map([[added, `New, answers ${percent(hits)}`], ...others]),
    );
  };

  const retryLess = (id: string, { kind, links }: Extract<Remedy, { kind: "limit" | "stop" }>) => {
    const { updateEdgeRetry } = topology.getState();
    const limits = kind === "limit";
    const patch = limits ? { retryLimit: RETRY_LIMIT } : { retries: undefined, retryLimit: undefined, backoffMs: undefined };
    edit(`fix:${id}`, () => links.forEach((link) => updateEdgeRetry(link, patch)));
    const does = limits ? `Retries now add at most ${percent(RETRY_LIMIT)}` : "Its retries are off";
    say(`${does}, so ${nameIn(parts())(id)} recovers.`, new Map([[id, limits ? "Fewer retries" : "No retries"]]));
  };

  const choicesOf = (remedies: Remedy[], act: (remedy: Remedy) => void, about: { node: SimNode; hosted: boolean; alone?: boolean }): Choice[] =>
    remedies
      .map((remedy) => ({
        ...remedyText(remedy, { ...about, nameOf: nameIn(parts()) }),
        icon: icons[remedy.kind],
        run: isEnough(remedy) ? () => act(remedy) : null,
      }))
      // What helps comes first.
      .sort((a, b) => Number(!a.run) - Number(!b.run));

  // More of the component itself, so the trouble never starts.
  const biggerOnes = async (id: string, watch: string, config: SimNode, setup: Setup): Promise<Remedy[] | null> => {
    const { componentId, category } = parts().find((each) => each.id === id)!.data;
    const [key] = sizesToTry(config, store.getState().run.frames, addsCopies(componentId, category));
    const size = await recorder.findSize(key, id, watch, setup);
    if (size === undefined) return null;
    if (key === "instances") return [{ kind: "copies", count: size, writes: 0 }];
    return key === "maxInstances" ? [] : [{ kind: "machine", key, size }];
  };

  // `room` is for the traffic beyond the limit, and otherwise it is for the traffic of the run.
  return async (id: string, watch = id, room = false, retries?: { links: string[]; only: boolean }): Promise<Choice[] | null> => {
    const { graph, load, outages, run, climb, fixing, setFixing } = store.getState();
    const config = configOf(id);
    const node = parts().find((each) => each.id === id);
    if (!node || !config || fixing) return null;
    const { componentId, category } = node.data;
    const tried = room && climb ? roomToTry(graph, climb.limits, id) : null;
    const more = tried ? growthOf(graph, climb!.limits, parts(), id) : [];
    const setup = tried ? { graph: tried.graph, load: tried.load, outages: [] } : { graph, load, outages };
    const profile = profileFor(componentId, category);
    if (retries) {
      setFixing(id);
      const about = { node: id, links: retries.links };
      const fewer = await recorder.findFewerRetries(about, setup);
      const sizes = fewer && !retries.only ? await biggerOnes(id, watch, config, setup) : [];
      setFixing(null);
      if (!fewer || !sizes || !parts().some((each) => each.id === id)) return null;
      return choicesOf([...fewer, ...sizes], (remedy) => {
        if (remedy.kind === "limit" || remedy.kind === "stop") retryLess(id, remedy);
        else if (remedy.kind === "machine") resize(id, remedy.key, remedy.size!, []);
        else if (remedy.kind === "copies") resize(id, "instances", remedy.count!, []);
      }, { node: config, hosted: isHosted(componentId), alone: profile.alone });
    }
    if (hasWays(node.data)) {
      const hosted = isHosted(componentId);
      const copies = !hosted && !profile.alone;
      const keys = sizesToTry(config, run.frames, false);
      setFixing(id);
      const remedies = await recorder.findRemedies({ node: id, watch, keys, copies }, setup);
      setFixing(null);
      if (!remedies || !parts().some((each) => each.id === id)) return null;
      const all: Remedy[] = profile.alone ? [...remedies, { kind: "copies", count: null, writes: 1 }] : remedies;
      const act = (remedy: Remedy) => {
        if (remedy.kind === "machine") resize(id, remedy.key, remedy.size!, more);
        else if (remedy.kind === "copies") resize(id, "instances", remedy.count!, more);
        else if (remedy.kind === "cache" || remedy.kind === "caching") cacheMore(id, remedy, more);
      };
      return choicesOf(all, act, { node: config, hosted, alone: profile.alone });
    }
    const keys = sizesToTry(config, run.frames, addsCopies(componentId, category));
    setFixing(id);
    let key: SizeKey = keys[0];
    let size: number | null | undefined = null;
    for (key of keys) {
      size = await recorder.findSize(key, id, watch, setup);
      if (size !== null) break;
    }
    setFixing(null);
    const name = parts().find((each) => each.id === id)?.data.label;
    if (size === undefined || !name) return null;
    if (size === null) say(`A bigger ${name} alone doesn't fix this.`);
    else resize(id, key, size, []);
    return null;
  };
}
