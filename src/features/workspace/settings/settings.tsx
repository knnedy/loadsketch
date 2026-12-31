"use client";

import type { ReactNode } from "react";
import { Group, Trash2, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Field, secondary, Section } from "@/components/controls";
import { Scroll } from "@/components/scroll";
import { Tile } from "@/components/tile";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRun } from "@/features/run/run-provider";
import { inkOf, paperOf } from "@/lib/catalog/colors";
import { baseOf, profileFor } from "@/lib/simulation/profiles";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";
import type { AppNode, TopologyGroupData, TopologyNodeData } from "@/lib/topology/types";
import { isNote, isPart, lookOf, nameOf } from "@/lib/topology/kinds";
import { GroupSettings } from "./group-settings";
import { LinkSettings } from "./link-settings";
import { onlyPlaces, PartSettings, specs } from "./part-settings";

function NameField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <input
      key={value}
      aria-label="Name"
      defaultValue={value}
      maxLength={MAX_LABEL_LENGTH}
      onBlur={(event) => {
        const next = event.target.value.trim();
        if (next && next !== value) onChange(next);
        else event.target.value = value;
      }}
      onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      className="-ml-1 w-full truncate rounded-sm bg-transparent px-1 text-base leading-5.5 font-semibold tracking-tight hover:bg-(--hover)"
    />
  );
}

function Frame({
  sign,
  title,
  subtitle,
  children,
}: {
  sign?: ReactNode;
  title: ReactNode;
  subtitle?: string;
  children: ReactNode;
}) {
  const { remove, select } = useDiagram();
  // Everything but a link has its own bar on the canvas.
  const link = useTopologyStore((s) => !s.nodes.some((n) => n.selected));
  return (
    <>
      <header className="flex shrink-0 items-center gap-3 pt-3.5 pr-2.5 pb-3 pl-4 max-lg:pt-6">
        {sign}
        <div className="min-w-0 flex-1">
          {title}
          {subtitle && <div className="truncate text-xs text-muted-foreground">{subtitle}</div>}
        </div>
        {link && (
          <button type="button" aria-label="Remove" title="Remove" onClick={remove} className="press -mr-3 grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
            <Trash2 className="size-4" />
          </button>
        )}
        <button type="button" aria-label="Close settings" title="Close (Esc)" onClick={() => select([])} className="press grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <X className="size-4" />
        </button>
      </header>
      <Scroll className="flex-1 text-sm">
        {children}
      </Scroll>
    </>
  );
}

const Sign = ({ children }: { children: ReactNode }) => (
  <span className="grid size-9 shrink-0 place-items-center rounded-[28%] bg-(--track) text-muted-foreground">
    {children}
  </span>
);
const Heading = ({ children }: { children: ReactNode }) => (
  <h2 className="truncate text-base leading-5.5 font-semibold tracking-tight">{children}</h2>
);

const canSet = {
  capacity: (data: TopologyNodeData) =>
    canSet.instances(data) && !onlyPlaces(baseOf(data.componentId, data.category)),
  instances: (data: TopologyNodeData) =>
    Number.isFinite(baseOf(data.componentId, data.category).capacity) &&
    !profileFor(data.componentId, data.category).single &&
    !profileFor(data.componentId, data.category).alone,
};

function SeveralSettings({ nodes }: { nodes: AppNode[] }) {
  const { edit, addGroup } = useDiagram();
  const update = useTopologyStore((s) => s.updateSelectedConfig);
  const sized = nodes
    .filter(isPart)
    .filter((node) => canSet.instances(node.data));
  const keys = (["capacity", "instances"] as const).filter((key) => sized.some((n) => canSet[key](n.data)));
  const shared = (key: "capacity" | "instances") => {
    const values = sized.filter((n) => canSet[key](n.data)).map((n) => n.data[key] ?? baseOf(n.data.componentId, n.data.category)[key]);
    return { value: values[0], mixed: new Set(values).size > 1 };
  };
  return (
    <>
      <Section>
        <button type="button" onClick={addGroup} className={`${secondary} w-full`}>
          <Group />
          Put them in a group
        </button>
      </Section>
      {sized.length > 0 && (
        <Section title="Change together" aside={sized.length < nodes.length ? `${sized.length} of ${nodes.length}` : undefined}>
          {keys.map((key) => (
            <Field
              key={key}
              {...specs[key]}
              {...shared(key)}
              onChange={(next) =>
                edit(`several:${key}`, () =>
                  update({ [key]: next }, canSet[key]),
                )
              }
            />
          ))}
        </Section>
      )}
    </>
  );
}

export function Settings() {
  const nodes = useTopologyStore(useShallow((s) => s.nodes.filter((n) => n.selected)));
  const edges = useTopologyStore(useShallow((s) => s.edges.filter((e) => e.selected)));
  const renameNode = useTopologyStore((s) => s.renameNode);
  const renameGroup = useTopologyStore((s) => s.renameGroup);
  const names = useRun((s) => s.names);
  const count = nodes.length + edges.length;
  const [node] = nodes;
  const [edge] = edges;

  // A note is edited where it is, so it has nothing to say here.
  if (!count || (count === 1 && node && isNote(node))) return null;
  if (count > 1) {
    return (
      <Frame sign={<Sign>{count}</Sign>} title={<Heading>{count} selected</Heading>} subtitle="Changes apply to all of them">
        {nodes.length > 1 && <SeveralSettings nodes={nodes} />}
      </Frame>
    );
  }
  if (edge) {
    return (
      <Frame
        key={edge.id}
        title={
          <Heading>
            Link
            <span className="sr-only">
              {" "}from {names.get(edge.source)} to {names.get(edge.target)}
            </span>
          </Heading>
        }>
        <LinkSettings edge={edge} />
      </Frame>
    );
  }
  if (isPart(node)) {
    const look = lookOf(node.data);
    return (
      <Frame
        key={node.id}
        sign={<Tile icon={look.icon} kind={look.kind} size={40} />}
        title={<NameField value={node.data.label} onChange={(name) => renameNode(node.id, name)} />}
        subtitle={look.type}>
        <PartSettings id={node.id} data={node.data} />
      </Frame>
    );
  }
  const { color, ink } = node.data as TopologyGroupData;
  return (
    <Frame
      key={node.id}
      sign={
        <span
          data-area={paperOf(color).id}
          data-ink={inkOf(ink)}
          className="grid size-10 shrink-0 place-items-center rounded-[28%] border border-(--area-line) bg-(--area) text-(--ink) [&_svg]:size-5">
          <Group />
        </span>
      }
      title={<NameField value={nameOf(node)} onChange={(name) => renameGroup(node.id, name)} />}
      subtitle="Group">
      <GroupSettings group={node} />
    </Frame>
  );
}
