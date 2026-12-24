"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  getBezierPath,
  getSmoothStepPath,
  Handle,
  NodeToolbar,
  Position,
  ReactFlow,
  useReactFlow,
  type EdgeProps,
  type FitViewOptions,
  type NodeProps,
} from "@xyflow/react";
import { designs } from "../designs";
import { readingOf, type LinkEdge, type PartNode } from "../scene";
import { useEditorContext } from "../use-editor";
import { PartBody } from "./part-body";
import { Settings } from "./settings";

function PartNodeView({ id, data, selected }: NodeProps<PartNode>) {
  const { design, tall, frame } = useEditorContext();
  const { node } = designs[design];
  const reading = readingOf(data.preset, frame?.nodes[id]);
  return (
    <div style={node}>
      {data.preset !== "client" && (
        <Handle type="target" position={tall ? Position.Top : Position.Left} />
      )}
      <PartBody
        design={design}
        part={data}
        reading={reading}
        selected={selected}
        tall={tall}
      />
      <Handle type="source" position={tall ? Position.Bottom : Position.Right} />
      {design === "meter" && (
        <NodeToolbar position={Position.Bottom} offset={10}>
          <div className="panel enter w-68 p-4">
            <Settings id={id} />
          </div>
        </NodeToolbar>
      )}
    </div>
  );
}

const ARROW = "-7,-4 0,0 -7,4";

function LinkView({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
}: EdgeProps<LinkEdge>) {
  const { design, tall, frame, playing } = useEditorContext();
  const { curve } = designs[design];
  // Points sit half outside the card. The line starts at the card's edge and
  // stops a little short of the next one, to leave room for the arrow.
  const start = tall
    ? { sourceX, sourceY: sourceY - 5 }
    : { sourceX: sourceX - 5, sourceY };
  const shape = { ...start, targetX, targetY, sourcePosition, targetPosition };
  const [path] =
    curve === "step"
      ? getSmoothStepPath({ ...shape, borderRadius: 12, offset: 12 })
      : getBezierPath(shape);

  const now = frame?.edges[id];
  const flow = now?.flow ?? 0;
  const refused = now && now.rejected >= 0.5 ? "" : undefined;
  // Only Meter uses width for traffic. The others show it as movement.
  const width = design === "meter" ? 1.5 + Math.min(1, Math.sqrt(flow / 8000)) * 5 : 1.5;
  return (
    <>
      <BaseEdge
        path={path}
        className="link"
        data-refused={refused}
        style={{ "--width": `${width}px` } as React.CSSProperties}
      />
      {design !== "meter" && playing && flow >= 0.5 && (
        <path d={path} className="flow" data-refused={refused} />
      )}
      <polygon
        points={ARROW}
        transform={`translate(${targetX + (tall ? 0 : 3)} ${targetY + (tall ? 3 : 0)}) rotate(${tall ? 90 : 0})`}
        fill={refused === "" ? "var(--hot-fill)" : "var(--line)"}
      />
    </>
  );
}

const nodeTypes = { part: PartNodeView };
const edgeTypes = { link: LinkView };

export function Canvas({ fit }: { fit: FitViewOptions["padding"] }) {
  const editor = useEditorContext();
  const { fitView } = useReactFlow();
  const view: FitViewOptions = { maxZoom: 1.15, padding: fit };

  // Something new may land behind a panel, so bring everything into view.
  const count = editor.nodes.length;
  const shown = useRef(count);
  const showAll = useEffectEvent(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    fitView({ ...view, duration: still ? 0 : 250 });
  });
  useEffect(() => {
    if (count > shown.current) showAll();
    shown.current = count;
  }, [count]);

  return (
    <ReactFlow
      nodes={editor.nodes}
      edges={editor.edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={editor.onNodesChange}
      onEdgesChange={editor.onEdgesChange}
      onConnect={editor.connect}
      deleteKeyCode={["Backspace", "Delete"]}
      elevateEdgesOnSelect={false}
      minZoom={0.3}
      maxZoom={2}
      fitView
      fitViewOptions={view}
      className="bg-(--canvas)!">
      {designs[editor.design].dots && (
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.5}
          color="color-mix(in oklch, var(--line) 55%, transparent)"
        />
      )}
    </ReactFlow>
  );
}
