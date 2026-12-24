"use client";

import { Link2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { protocolPresets } from "@/lib/catalog/protocols";
import { presetFor } from "@/lib/simulation/catalog-presets";
import { PRESETS } from "@/lib/simulation/presets";
import type { Fanout } from "@/lib/simulation/types";
import type {
  EdgeDirection,
  EdgeStyle,
  NodeCategory,
  TopologyNodeData,
} from "@/lib/topology/types";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import {
  Callout,
  Field,
  Section,
  Segmented,
  SpecStrip,
  UnitInput,
  toPercent,
  type SegmentOption,
} from "@/components/field-parts";
import { EdgeBreakerSection } from "./edge-breaker-section";
import { EdgeRetrySection } from "./edge-retry-section";

const STYLE_OPTIONS: SegmentOption<EdgeStyle>[] = [
  {
    value: "sync",
    label: "Sync",
    description:
      "The caller blocks on the response. Errors, drops and timeouts at the target propagate to the caller, and the work it already did is wasted.",
  },
  {
    value: "async",
    label: "Async",
    description:
      "Fire-and-forget. The caller succeeds once the hand-off is accepted. Drops at the target are silent loss: reported separately and not counted against goodput.",
  },
];

const DIRECTION_OPTIONS: SegmentOption<EdgeDirection>[] = [
  {
    value: "forward",
    label: "Forward",
    description:
      "Arrowhead at the target. Rendering only: requests always flow source → target.",
  },
  {
    value: "bidirectional",
    label: "Both ends",
    description:
      "Arrowheads at both ends. Rendering only: requests always flow source → target.",
  },
  {
    value: "none",
    label: "None",
    description:
      "No arrowheads. Rendering only: requests always flow source → target.",
  },
];

function EndpointDot({ category }: { category?: NodeCategory }) {
  return (
    <span
      className="h-1.5 w-1.5 shrink-0 rounded-full"
      style={{
        background: category
          ? `var(--cat-${category})`
          : "var(--muted-foreground)",
      }}
    />
  );
}

export function EdgeConfig({ id }: { id: string }) {
  const edge = useTopologyStore((s) => s.edges.find((e) => e.id === id));
  const nodes = useTopologyStore((s) => s.nodes);
  const edges = useTopologyStore((s) => s.edges);
  const updateEdgeLabel = useTopologyStore((s) => s.updateEdgeLabel);
  const updateEdgeStyle = useTopologyStore((s) => s.updateEdgeStyle);
  const updateEdgeDirection = useTopologyStore((s) => s.updateEdgeDirection);
  const updateEdgeShare = useTopologyStore((s) => s.updateEdgeShare);

  if (!edge?.data) return null;
  const data = edge.data;

  const sourceNode = nodes.find((n) => n.id === edge.source);
  const targetNode = nodes.find((n) => n.id === edge.target);
  const sourceCategory =
    sourceNode && "category" in sourceNode.data
      ? (sourceNode.data as TopologyNodeData).category
      : undefined;
  const targetCategory =
    targetNode && "category" in targetNode.data
      ? (targetNode.data as TopologyNodeData).category
      : undefined;
  const sourceLabel =
    sourceNode && "label" in sourceNode.data
      ? (sourceNode.data as { label: string }).label
      : edge.source;
  const targetLabel =
    targetNode && "label" in targetNode.data
      ? (targetNode.data as { label: string }).label
      : edge.target;

  const sourceData =
    sourceNode?.type === "component"
      ? (sourceNode.data as TopologyNodeData)
      : undefined;
  const sourcePreset = sourceData
    ? PRESETS[presetFor(sourceData.componentId, sourceData.category)]
    : undefined;
  const fanout: Fanout = sourceData?.fanout ?? sourcePreset?.fanout ?? "all";
  const splits = fanout === "split";
  const fromQueue = sourcePreset?.role === "queue";
  const isAsync = data.style === "async" || fromQueue;

  const weights = edges
    .filter((e) => e.source === edge.source)
    .map((e) => e.data?.share ?? 1);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const portion =
    totalWeight > 0 ? Math.round(((data.share ?? 1) / totalWeight) * 100) : 0;

  const retries = data.retries ?? 0;
  const retrying = retries > 0 && !isAsync;

  const threshold = data.breakerThreshold ?? 0;
  const breaking = threshold > 0 && !isAsync;

  return (
    <>
      <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
        <Link2 size={11} />
        Edge
      </span>
      <div className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <EndpointDot category={sourceCategory} />
        <span className="truncate">{sourceLabel}</span>
        <span className="shrink-0 text-muted-foreground">→</span>
        <EndpointDot category={targetCategory} />
        <span className="truncate">{targetLabel}</span>
      </div>

      <SpecStrip
        items={[
          { label: "Mode", value: isAsync ? "async" : "sync" },
          splits
            ? { label: "Share", value: `${portion}%` }
            : { label: "Calls", value: `${toPercent(data.share ?? 1)}%` },
          {
            label: "Retry",
            value: retrying ? `${retries}×` : "off",
            tone: retrying ? "default" : "muted",
          },
          {
            label: "Breaker",
            value: breaking ? `${toPercent(threshold)}%` : "off",
            tone: breaking ? "default" : "muted",
          },
        ]}
      />

      <Section title="Invocation">
        {fromQueue ? (
          <Callout>
            Edges leaving a queue are always asynchronous: the queue delivers
            without waiting for a response.
          </Callout>
        ) : (
          <Segmented
            label="Call style"
            value={data.style}
            options={STYLE_OPTIONS}
            onChange={(style) => updateEdgeStyle(id, style)}
          />
        )}
      </Section>

      {sourceData && (
        <Section title="Traffic">
          {splits ? (
            <Field
              id="edge-share"
              label="Weight"
              hint={`Receives ~${portion}% of ${sourceLabel}'s requests, relative to its other outgoing edges.`}
              changed={data.share !== undefined}
              onReset={() => updateEdgeShare(id, undefined)}>
              <UnitInput
                id="edge-share"
                value={data.share}
                base={1}
                unit="weight"
                min={0}
                max={1}
                step={0.01}
                onChange={(share) => updateEdgeShare(id, share)}
              />
            </Field>
          ) : (
            <Field
              id="edge-share"
              label="Call probability"
              hint="Fraction of requests that invoke this edge. 100% = every request; lower for conditional calls such as payments."
              changed={data.share !== undefined}
              onReset={() => updateEdgeShare(id, undefined)}>
              <UnitInput
                id="edge-share"
                value={
                  data.share === undefined ? undefined : toPercent(data.share)
                }
                base={100}
                unit="%"
                min={0}
                max={100}
                step={0.1}
                onChange={(percent) =>
                  updateEdgeShare(
                    id,
                    percent === undefined ? undefined : percent / 100,
                  )
                }
              />
            </Field>
          )}
        </Section>
      )}

      <EdgeRetrySection
        id={id}
        data={data}
        retries={retries}
        isAsync={isAsync}
        targetLabel={targetLabel}
      />

      <EdgeBreakerSection
        id={id}
        data={data}
        threshold={threshold}
        breaking={breaking}
        retrying={retrying}
        isAsync={isAsync}
        targetLabel={targetLabel}
      />

      <Section title="Appearance">
        <Field
          id="edge-label"
          label="Label"
          hint="Text shown on the edge, such as the protocol.">
          <Input
            id="edge-label"
            value={data.label ?? ""}
            maxLength={MAX_LABEL_LENGTH}
            onChange={(e) => updateEdgeLabel(id, e.target.value)}
            placeholder="e.g. HTTP, gRPC"
          />
          <div className="flex flex-wrap gap-1">
            {protocolPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => updateEdgeLabel(id, preset)}
                className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
                {preset}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Arrowheads">
          <Segmented
            label="Arrowheads"
            value={data.direction}
            options={DIRECTION_OPTIONS}
            onChange={(direction) => updateEdgeDirection(id, direction)}
          />
        </Field>
      </Section>
    </>
  );
}
