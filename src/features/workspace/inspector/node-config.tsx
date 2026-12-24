"use client";

import { ChevronDown } from "lucide-react";
import {
  componentCatalog,
  getAnnotation,
  getCategoryDef,
} from "@/lib/catalog/components";
import { presetFor } from "@/lib/simulation/catalog-presets";
import { PRESETS } from "@/lib/simulation/presets";
import type { NodeCategory, TopologyNodeData } from "@/lib/topology/types";
import type { NodeConfigPatch } from "@/features/diagram/store/types";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { Section, SpecStrip } from "@/components/field-parts";
import { NodeConfigField } from "./node-config-field";
import {
  FIELD_KEYS,
  LAYOUT,
  OVERRIDE_KEYS,
  type FieldKey,
} from "./node-config-layout";
import { specsFor } from "./node-specs";

function CategoryChip({ category }: { category: NodeCategory }) {
  const def = getCategoryDef(category);
  const color = `var(--cat-${category})`;
  return (
    <span
      className="inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium"
      style={{
        background: `color-mix(in oklch, ${color} 16%, transparent)`,
        color,
      }}>
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ background: color }}
      />
      {def.label}
    </span>
  );
}

export function NodeConfig({ id }: { id: string }) {
  const node = useTopologyStore((s) => s.nodes.find((n) => n.id === id));
  const updateNodeConfig = useTopologyStore((s) => s.updateNodeConfig);

  if (!node || node.type !== "component") return null;

  const data = node.data as TopologyNodeData;
  const key = presetFor(data.componentId, data.category);
  const base = PRESETS[key];
  const layout = LAYOUT[key];
  const component = componentCatalog.find((c) => c.id === data.componentId);

  const set = (patch: NodeConfigPatch) => updateNodeConfig(id, patch);
  const changed = OVERRIDE_KEYS.filter((k) => data[k] !== undefined);
  const advancedChanged = layout.advanced.some((field) =>
    FIELD_KEYS[field].some((k) => data[k] !== undefined),
  );

  function resetAll() {
    set(
      Object.fromEntries(
        OVERRIDE_KEYS.map((k) => [k, undefined]),
      ) as NodeConfigPatch,
    );
  }

  const renderField = (field: FieldKey) => (
    <NodeConfigField
      key={field}
      field={field}
      data={data}
      base={base}
      set={set}
    />
  );

  return (
    <>
      <CategoryChip category={data.category} />
      <h3 className="mt-2 text-sm font-semibold text-foreground">
        {data.label}
      </h3>
      {component && (
        <p className="mt-0.5 text-xs text-muted-foreground italic">
          ({getAnnotation(component)})
        </p>
      )}

      <SpecStrip items={specsFor(key, data, base)} />

      {changed.length > 0 && (
        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {changed.length} {changed.length === 1 ? "override" : "overrides"}
          </span>
          <button
            type="button"
            onClick={resetAll}
            className="underline-offset-2 hover:text-foreground hover:underline">
            Reset all
          </button>
        </div>
      )}

      {layout.sections.map((section) => (
        <Section key={section.title} title={section.title}>
          {section.fields.map(renderField)}
        </Section>
      ))}

      {layout.advanced.length > 0 && (
        <details
          open={advancedChanged}
          className="group mt-5 border-t border-border pt-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-semibold tracking-wide text-muted-foreground uppercase select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
            Advanced
            <ChevronDown
              size={12}
              className="transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            {layout.advanced.map(renderField)}
          </div>
        </details>
      )}
    </>
  );
}
