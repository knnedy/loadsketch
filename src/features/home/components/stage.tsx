"use client";

import "../home.css";
import { useEffect, useEffectEvent, useState } from "react";
import { ReactFlowProvider, useNodesInitialized, useReactFlow, useViewport, useViewportStore } from "@xyflow/react";
import { primary, secondary } from "@/components/controls";
import { useCopy, type SaveCopy } from "@/components/use-copy";
import { Canvas } from "@/features/canvas/components/canvas";
import { DiagramActionsProvider, useDiagram } from "@/features/diagram/diagram-actions";
import {
  TopologyProvider,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import { NextStep, Sign, useAnswer } from "@/features/run/components/answer";
import { Player } from "@/features/run/components/player";
import { RunProvider, useMessage, useRun, useRunApi } from "@/features/run/run-provider";
import { settingsOf } from "@/features/run/store/run-store";
import { exampleWithNote, smallExample, withoutNote, type Example } from "@/lib/catalog/example";
import type { RunSettings } from "@/lib/simulation/run-settings";
import { prepareSave } from "@/lib/topology/io";
import { CARD, isNote } from "@/lib/topology/kinds";
import type { AppEdge, AppNode } from "@/lib/topology/types";
import { useStage } from "./open-this";

const SPIKE: RunSettings = {
  profile: { kind: "spike", startS: 60, durationS: 120, factor: 3 },
  outages: [],
};
// Shortly after the traffic arrives, for people who want nothing to move.
const STILL_AT = 75;

// Runs by itself: this diagram is here to be watched, not designed.
function Start() {
  const topology = useTopologyStoreApi();
  const run = useRunApi();
  useEffect(() => {
    topology.setState({ running: true });
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      run.getState().seek(STILL_AT);
    }
  }, [topology, run]);
  return null;
}

const textOf = (nodes: AppNode[], edges: AppEdge[], run: RunSettings) =>
  JSON.stringify([prepareSave(nodes, edges), run]);

// A fix that was just asked for is waited for, so it comes along.
const fixed = (run: ReturnType<typeof useRunApi>) =>
  new Promise<void>((done) => {
    if (!run.getState().fixing) return done();
    const stop = run.subscribe(({ fixing }) => {
      if (fixing) return;
      stop();
      done();
    });
  });

// Lets the button beside the headline open what is on screen.
function Opener({ example, saveCopy }: { example: Example; saveCopy?: SaveCopy }) {
  const topology = useTopologyStoreApi();
  const run = useRunApi();
  const { copy, busy, says } = useCopy(saveCopy, "top-20 inset-x-5 mx-auto");
  const open = useEffectEvent(() => {
    const { nodes, edges } = topology.getState();
    const settings = settingsOf(run.getState());
    const { name, topology: original } = example;
    // The note has no place on this page, but it belongs to the design.
    const all = [...nodes, ...original.nodes.filter(isNote)];
    const untouched =
      textOf(all, edges, settings) === textOf(original.nodes, original.edges, SPIKE);
    copy(name, { nodes: all, edges, run: settings, untouched });
  });
  useEffect(() => {
    let here = true;
    const start = async () => {
      useStage.setState({ busy: true });
      await fixed(run);
      if (!here) return;
      useStage.setState({ busy: false });
      open();
    };
    useStage.setState({ open: () => void start() });
    return () => {
      here = false;
      useStage.setState({ open: null, busy: false });
    };
  }, [run]);
  useEffect(() => useStage.setState({ busy }), [busy]);
  return says;
}

// Room for the player, with what happened above it where there is no space beside it.
const LEAST = 0.24;
const PLAYER = { small: 178, large: 116 };

// Keeps the diagram between the headline and the player at any size.
function Fit() {
  const { getNodes, getNodesBounds, setViewport } = useReactFlow();
  const measured = useNodesInitialized();
  const width = useViewportStore((s) => s.width);
  const height = useViewportStore((s) => s.height);
  useEffect(() => {
    if (!measured) return;
    const words = document.querySelector("[data-words]")!.getBoundingClientRect();
    const stage = document.querySelector(".stage")!.getBoundingClientRect();
    const wide = width >= 1024;
    const top = words.bottom - stage.top + 28;
    const bottom = height - (wide ? PLAYER.large : PLAYER.small);
    // In line with the headline.
    const side = width >= 640 ? 32 : 16;
    const box = getNodesBounds(getNodes());
    // A window can be too low for all three, and then the diagram goes under the player.
    const fits = Math.min((width - 2 * side) / box.width, (bottom - top) / box.height, 1.4);
    const zoom = Math.max(fits, LEAST);
    void setViewport({
      x: side - box.x * zoom + (wide ? 0 : (width - 2 * side - box.width * zoom) / 2),
      y: top + (bottom - top - box.height * zoom) * 0.4 - box.y * zoom,
      zoom,
    });
  }, [getNodes, getNodesBounds, setViewport, measured, width, height]);
  return null;
}

// The corner of the diagram that is empty: below its first cards, and beside
// whatever comes lower. It is where the canvas puts it, at any size.
function usePlace(nodes: AppNode[]) {
  const { x, y, zoom } = useViewport();
  const tops = nodes.filter((node) => !node.parentId);
  const left = Math.min(...tops.map((node) => node.position.x));
  const first = tops.find((node) => node.position.x === left)!;
  const bottom = first.position.y + CARD.height;
  const beside = tops.filter((node) => node.position.y > bottom).map((node) => node.position.x);
  const right = beside.length ? Math.min(...beside) : left + 640;
  return {
    x: Math.round(x + left * zoom),
    y: Math.round(y + bottom * zoom + 36),
    width: Math.round(Math.min(440, (right - left) * zoom - 56)),
  };
}

// Says what broke once it has, and offers to fix it. On a wide screen it is
// written on the canvas, and otherwise it is the first line of the player.
function Verdict({ inPlayer = false, nodes }: { inPlayer?: boolean; nodes: AppNode[] }) {
  const place = usePlace(nodes);
  const answer = useAnswer();
  const { early, tone, title, why } = answer;
  const problem = useRun((s) => s.findings.problem);
  // The limit has a list of its own, which this small card has no room for.
  const next = problem?.fix ? answer.next : null;
  const { undo } = useDiagram();
  const message = useMessage();
  if (tone === "busy") return null;
  const size = inPlayer ? "h-10! flex-1 sm:h-8! sm:flex-none" : "h-8!";
  const buttons = !early && (next || message?.changed) && (
    <div className={`flex gap-2 ${inPlayer ? "max-sm:w-full" : "mt-3"}`}>
      {next && <NextStep step={next} className={`${primary} ${size}`} />}
      {message?.changed && (
        <button type="button" onClick={undo} className={`${secondary} ${size}`}>Undo</button>
      )}
    </div>
  );
  if (inPlayer) {
    return (
      <section aria-label="What happened" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-t-[15px] border-b bg-(--hover) px-3 py-2 lg:hidden">
        <h2 className="flex min-w-0 flex-1 gap-2 font-semibold">
          <Sign tone={tone} />
          <span className="text-pretty">
            {title}
            <span className={`font-normal text-muted-foreground sm:block ${early ? "max-sm:before:content-['._']" : "max-sm:hidden"}`}>{why}</span>
          </span>
        </h2>
        {buttons}
      </section>
    );
  }
  return (
    <section
      aria-label="What happened"
      className="absolute top-0 left-0 z-20 text-sm max-lg:hidden"
      style={{ transform: `translate(${place.x}px, ${place.y}px)`, width: place.width }}>
      <div aria-hidden className="absolute -inset-3 -z-10 bg-(--canvas) opacity-85 blur-lg" />
      <h2 className={`flex gap-2.5 text-xl leading-6 font-semibold tracking-[-0.02em] text-balance ${tone === "hot" ? "text-(--hot)" : ""}`}>
        <Sign tone={tone} className="mt-0.75" />
        {title}
      </h2>
      <p className="mt-1.5 max-w-100 leading-5 text-pretty text-muted-foreground">{why}</p>
      {buttons}
    </section>
  );
}

export default function Stage({ saveCopy }: { saveCopy?: SaveCopy }) {
  const [example] = useState(() =>
    matchMedia("(min-width: 640px)").matches ? exampleWithNote("url-shortener")! : smallExample(),
  );
  const [topology] = useState(() => withoutNote(example));
  return (
    <TopologyProvider initialTopology={topology}>
      <RunProvider initialRun={SPIKE}>
        <ReactFlowProvider>
          <DiagramActionsProvider>
            <Start />
            <Fit />
            <div className="stage absolute inset-0">
              <Canvas inPage />
              <Player compare={false}>
                <Verdict inPlayer nodes={topology.nodes} />
              </Player>
            </div>
            <Verdict nodes={topology.nodes} />
            <Opener example={example} saveCopy={saveCopy} />
          </DiagramActionsProvider>
        </ReactFlowProvider>
      </RunProvider>
    </TopologyProvider>
  );
}
