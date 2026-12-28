"use client";

import "../home.css";
import { useEffect, useEffectEvent, useState } from "react";
import { ReactFlowProvider, useNodesInitialized, useReactFlow, useViewportStore } from "@xyflow/react";
import { primary, secondary } from "@/components/controls";
import { useCopy, type SaveCopy } from "@/components/use-copy";
import { Canvas } from "@/features/canvas/components/canvas";
import { DiagramActionsProvider, useDiagram } from "@/features/diagram/diagram-actions";
import {
  TopologyProvider,
  useTopologyStoreApi,
} from "@/features/diagram/store/topology-provider";
import { Sign, useAnswer } from "@/features/run/components/answer";
import { Player } from "@/features/run/components/player";
import { RunProvider, useMessage, useRun, useRunApi } from "@/features/run/run-provider";
import { settingsOf } from "@/features/run/store/run-store";
import { exampleOf, exampleWithNote } from "@/lib/catalog/example";
import type { RunSettings } from "@/lib/simulation/run-settings";
import { prepareSave } from "@/lib/topology/io";
import { isNote } from "@/lib/topology/kinds";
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
function Opener({ example, saveCopy }: { example: string; saveCopy?: SaveCopy }) {
  const topology = useTopologyStoreApi();
  const run = useRunApi();
  const { copy, busy, says } = useCopy(saveCopy, "top-20 inset-x-5 mx-auto");
  const open = useEffectEvent(() => {
    const { nodes, edges } = topology.getState();
    const settings = settingsOf(run.getState());
    const { name, topology: original } = exampleWithNote(example)!;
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

// Keeps the diagram between the headline and the player at any size.
function Fit() {
  const { fitView } = useReactFlow();
  const measured = useNodesInitialized();
  const width = useViewportStore((s) => s.width);
  const height = useViewportStore((s) => s.height);
  useEffect(() => {
    if (!measured) return;
    const padding =
      width < 1024
        ? ({ x: "16px", top: "340px", bottom: "270px" } as const)
        : ({ x: "4%", top: "360px", bottom: "112px" } as const);
    void fitView({ minZoom: 0.2, maxZoom: 1.15, padding });
  }, [fitView, measured, width, height]);
  return null;
}

// Says what broke once it has, and offers to fix it.
function Verdict() {
  const answer = useAnswer();
  const { early, tone, title, why } = answer;
  const problem = useRun((s) => s.findings.problem);
  // The limit has a list of its own, which this small card has no room for.
  const next = problem?.fix ? answer.next : null;
  const { undo } = useDiagram();
  const message = useMessage();
  if (tone === "busy") return null;
  return (
    <section
      aria-label="What happened"
      className="panel absolute right-5 bottom-29 left-5 z-20 p-4 text-sm sm:mx-auto sm:max-w-96 lg:top-24 lg:right-8 lg:bottom-auto lg:left-auto lg:w-80">
      <h2 className="flex gap-2 text-base leading-5 font-semibold tracking-[-0.015em]">
        <Sign tone={tone} className="mt-px" />
        {title}
      </h2>
      <p className="mt-1.5 leading-4.5 text-pretty text-muted-foreground">{why}</p>
      {!early && (next || message?.changed) && (
        <div className="mt-3 flex gap-2">
          {next && (
            <button type="button" disabled={next.busy} onClick={next.run} className={`${primary} h-8! disabled:opacity-60`}>
              {next.label}
            </button>
          )}
          {message?.changed && (
            <button type="button" onClick={undo} className={`${secondary} h-8!`}>Undo</button>
          )}
        </div>
      )}
    </section>
  );
}

export default function Stage({ saveCopy }: { saveCopy?: SaveCopy }) {
  const [example] = useState(() =>
    matchMedia("(min-width: 640px)").matches ? "url-shortener" : "saas-starter",
  );
  const [topology] = useState(() => exampleOf(example));
  return (
    <TopologyProvider initialTopology={topology}>
      <RunProvider initialRun={SPIKE}>
        <ReactFlowProvider>
          <DiagramActionsProvider>
            <Start />
            <Fit />
            <div className="stage absolute inset-0">
              <Canvas inPage />
              <Player compare={false} />
            </div>
            <Verdict />
            <Opener example={example} saveCopy={saveCopy} />
          </DiagramActionsProvider>
        </ReactFlowProvider>
      </RunProvider>
    </TopologyProvider>
  );
}
