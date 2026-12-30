"use client";

import { CopyPlus, Layers, Server } from "lucide-react";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStoreApi } from "@/features/diagram/store/topology-provider";
import type { NodeConfigPatch } from "@/features/diagram/store/types";
import { componentCatalog } from "@/lib/catalog/components";
import { mostCopies, scales } from "@/lib/simulation/autoscale";
import { addsCopies, isHosted, profileFor } from "@/lib/simulation/profiles";
import { sizesToTry, type SizeKey } from "@/lib/simulation/recording";
import { NEW_CACHE, type Remedy } from "@/lib/simulation/remedies";
import { isEnough, remedyText } from "@/lib/simulation/remedy-text";
import { isPart } from "@/lib/topology/kinds";
import type { Choice } from "./components/choice-list";
import { inputTextOf, useRecorder, useRunApi } from "./run-provider";
import { nameIn, partitionsFor, UNITS, wasNow } from "./use-run-actions";

const icons = { machine: <Server />, caching: <Layers />, cache: <Layers />, copies: <CopyPlus /> };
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

  const resize = (id: string, key: SizeKey, found: number) => {
    const { graph } = store.getState();
    const config = configOf(id);
    if (!config) return;
    // It may have enough copies already, that only miss partitions.
    const enough = key === "instances" && found <= config.instances;
    const size = enough ? config.instances : found;
    const names = nameIn(parts());
    const copiesNow = key === "instances" || key === "maxInstances" ? { [key]: size } : {};
    const along = partitionsFor(graph, id, copiesNow, names);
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

  const cacheMore = (id: string, remedy: Extract<Remedy, { kind: "cache" | "caching" }>) => {
    const { hits } = remedy;
    if (hits === null) return;
    if (remedy.kind === "caching") {
      const [was, now] = [percent(remedy.was), percent(hits)];
      edit(`fix:${id}`, () => topology.getState().updateNodeConfigs(new Map([[remedy.cache, { hitRatio: hits }]])));
      return say(
        `${nameIn(parts())(remedy.cache)} now answers ${now} itself, was ${was}.`,
        new Map([[remedy.cache, `${was}, now ${now}`]]),
      );
    }
    const component = componentCatalog.find((item) => item.id === NEW_CACHE.componentId)!;
    const usual = profileFor(component.id, component.category).defaults.hitRatio;
    const name = nameIn(parts())(id);
    let added = "";
    edit(`fix:${id}`, () => {
      added = putBefore(component, id, remedy.links, hits === usual ? {} : { hitRatio: hits });
    });
    say(
      `${component.label} now answers ${percent(hits)} before it gets to ${name}.`,
      new Map([[added, `New, answers ${percent(hits)}`]]),
    );
  };

  return async (id: string, watch = id): Promise<Choice[] | null> => {
    const { graph, load, outages, run, fixing, setFixing } = store.getState();
    const config = configOf(id);
    const node = parts().find((each) => each.id === id);
    if (!node || !config || fixing) return null;
    const { componentId, category } = node.data;
    const setup = { graph, load, outages };
    const profile = profileFor(componentId, category);
    if (profile.preset === "database") {
      const hosted = isHosted(componentId);
      const copies = !hosted && !profile.alone;
      const keys = sizesToTry(config, run.frames, false);
      setFixing(id);
      const remedies = await recorder.findRemedies({ node: id, watch, keys, copies }, setup);
      setFixing(null);
      if (!remedies || !parts().some((each) => each.id === id)) return null;
      const all: Remedy[] = profile.alone ? [...remedies, { kind: "copies", count: null, writes: 1 }] : remedies;
      const act = (remedy: Remedy) => {
        if (remedy.kind === "machine") resize(id, remedy.key, remedy.size!);
        else if (remedy.kind === "copies") resize(id, "instances", remedy.count!);
        else cacheMore(id, remedy);
      };
      return all
        .map((remedy) => ({
          ...remedyText(remedy, { node: config, nameOf: nameIn(parts()), hosted, alone: profile.alone }),
          icon: icons[remedy.kind],
          run: isEnough(remedy) ? () => act(remedy) : null,
        }))
        // What helps comes first.
        .sort((a, b) => Number(!a.run) - Number(!b.run));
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
    else resize(id, key, size);
    return null;
  };
}
