"use client";

import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Group, StickyNote, Trash2, Copy } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { PRESETS } from "@/lib/simulation/presets";
import { MAX_LABEL_LENGTH } from "@/lib/topology/limits";
import type { AppNode } from "@/lib/topology/types";
import { Colours } from "../canvas/colours";
import { Tile } from "../canvas/part-node";
import { isArea, isNote, isPart, lookOf, nameOf } from "../kinds";
import { useWorkspace } from "../use-workspace";
import { Field, secondary, Section } from "./controls";
import { LinkSettings } from "./link-settings";
import { PartSettings, specs } from "./part-settings";
import { Message, Results } from "./results";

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
      className="-ml-1 w-full truncate rounded bg-transparent px-1 text-[15px] leading-5.5 font-semibold hover:bg-(--hover)"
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
  subtitle: string;
  children: ReactNode;
}) {
  const { openResults, duplicate, remove } = useWorkspace();
  const copies = useTopologyStore((s) => s.nodes.some((n) => n.selected && !isArea(n)));
  return (
    <>
      <div className="flex h-12 shrink-0 items-center px-2.5 text-[13px]">
        <button
          type="button"
          onClick={openResults}
          className="press flex h-8 items-center gap-1.5 rounded-lg px-1.5 pr-2.5 font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground">
          <ArrowLeft className="size-4" />
          Results
        </button>
        <span className="ml-auto flex text-muted-foreground">
          {copies && (
            <button type="button" aria-label="Duplicate" title="Duplicate" onClick={duplicate} className="press grid size-8 place-items-center rounded-lg hover:bg-(--hover) hover:text-foreground">
              <Copy className="size-4" />
            </button>
          )}
          <button type="button" aria-label="Remove" title="Remove" onClick={remove} className="press grid size-8 place-items-center rounded-lg hover:bg-(--hover) hover:text-foreground">
            <Trash2 className="size-4" />
          </button>
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain text-[13px]">
        <header className="flex items-center gap-3 px-4 pt-1 pb-4">
          {sign}
          <div className="min-w-0 flex-1">
            {title}
            <div className="truncate text-xs text-muted-foreground">{subtitle}</div>
          </div>
        </header>
        <Message />
        {children}
      </div>
    </>
  );
}

const Sign = ({ children }: { children: ReactNode }) => (
  <span className="grid size-9 shrink-0 place-items-center rounded-[28%] bg-(--track) text-muted-foreground [&_svg]:size-4.5">
    {children}
  </span>
);
const Heading = ({ children }: { children: ReactNode }) => (
  <h2 className="truncate text-[15px] leading-5.5 font-semibold">{children}</h2>
);

function Contents({ id }: { id: string }) {
  const inside = useTopologyStore(
    useShallow((s) => s.nodes.filter((node) => node.parentId === id)),
  );
  const reparent = useTopologyStore((s) => s.reparentNode);
  const { select } = useWorkspace();
  const group = useTopologyStore((s) => s.nodes.find((node) => node.id === id));
  if (!inside.length) {
    return (
      <Section title="Inside">
        <p className="text-muted-foreground">Drag components onto it to add them.</p>
      </Section>
    );
  }
  return (
    <Section title="Inside" aside={`${inside.length}`}>
      <ul className="-mx-2">
        {inside.map((node) => {
          const look = isPart(node) ? lookOf(node.data) : null;
          return (
            <li key={node.id} className="group/row flex items-center rounded-lg pr-1 hover:bg-(--hover)">
              <button type="button" onClick={() => select([node.id])} className="flex h-10 min-w-0 flex-1 items-center gap-2.5 px-2 text-left font-medium">
                {look ? <Tile icon={look.icon} kind={look.kind} size={26} /> : <StickyNote className="size-4" />}
                <span className="truncate">{nameOf(node)}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  reparent(node.id, null, {
                    x: node.position.x + group!.position.x,
                    y: node.position.y + group!.position.y,
                  })
                }
                className="press h-7 rounded-md px-2 text-xs text-muted-foreground opacity-0 group-hover/row:opacity-100 hover:text-foreground focus-visible:opacity-100">
                Take out
              </button>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function SeveralSettings({ nodes }: { nodes: AppNode[] }) {
  const { edit, addGroup } = useWorkspace();
  const update = useTopologyStore((s) => s.updateSelectedConfig);
  const sized = nodes
    .filter(isPart)
    .filter((node) => Number.isFinite(PRESETS[lookOf(node.data).preset].capacity));
  const shared = (key: "capacity" | "instances") => {
    const values = sized.map((n) => n.data[key] ?? PRESETS[lookOf(n.data).preset][key]);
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
          {(["capacity", "instances"] as const).map((key) => (
            <Field
              key={key}
              {...specs[key]}
              {...shared(key)}
              onChange={(next) =>
                edit(`several:${key}`, () =>
                  update({ [key]: next }, (data) =>
                    Number.isFinite(PRESETS[lookOf(data).preset].capacity),
                  ),
                )
              }
            />
          ))}
        </Section>
      )}
    </>
  );
}

export function Panel() {
  const nodes = useTopologyStore(useShallow((s) => s.nodes.filter((n) => n.selected)));
  const edges = useTopologyStore(useShallow((s) => s.edges.filter((e) => e.selected)));
  const renameNode = useTopologyStore((s) => s.renameNode);
  const renameGroup = useTopologyStore((s) => s.renameGroup);
  const setNoteColour = useTopologyStore((s) => s.updateNoteColor);
  const setGroupColour = useTopologyStore((s) => s.updateGroupColor);
  const { names } = useWorkspace();
  const count = nodes.length + edges.length;
  const [node] = nodes;
  const [edge] = edges;

  if (!count) return <Results />;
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
        sign={<Sign><ArrowRight /></Sign>}
        title={<Heading>To {names.get(edge.target)}</Heading>}
        subtitle={`From ${names.get(edge.source)}`}>
        <LinkSettings edge={edge} />
      </Frame>
    );
  }
  if (isPart(node)) {
    const look = lookOf(node.data);
    return (
      <Frame
        key={node.id}
        sign={<Tile icon={look.icon} kind={look.kind} size={36} />}
        title={<NameField value={node.data.label} onChange={(name) => renameNode(node.id, name)} />}
        subtitle={look.type}>
        <PartSettings id={node.id} data={node.data} />
      </Frame>
    );
  }
  const note = isNote(node);
  const { color } = node.data as { color: string };
  return (
    <Frame
      key={node.id}
      sign={<Sign>{note ? <StickyNote /> : <Group />}</Sign>}
      title={
        note ? (
          <Heading>{nameOf(node)}</Heading>
        ) : (
          <NameField value={nameOf(node)} onChange={(name) => renameGroup(node.id, name)} />
        )
      }
      subtitle={note ? "Note. Double-click it to write" : "Group"}>
      <Section title="Colour">
        <div className="-ml-1.5">
          <Colours
            value={color}
            onChange={(next) => (note ? setNoteColour : setGroupColour)(node.id, next)}
          />
        </div>
      </Section>
      {!note && <Contents id={node.id} />}
    </Frame>
  );
}
