"use client";

import { ContextMenu } from "@base-ui/react/context-menu";
import {
  Copy,
  Group,
  Maximize,
  Plus,
  Power,
  PowerOff,
  StickyNote,
  Trash2,
  Wand2,
} from "lucide-react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { Point } from "@/lib/topology/placement";
import { Divider, Item, popup } from "../frame/menu";
import { isArea, isPart, lookOf } from "@/lib/topology/kinds";
import { useWorkspace } from "../use-workspace";

export type MenuTarget =
  | { kind: "node" | "edge"; id: string }
  | { kind: "canvas"; at?: Point };

function NodeItems({ id }: { id: string }) {
  const node = useTopologyStore((s) => s.nodes.find((item) => item.id === id));
  const count = useTopologyStore((s) => s.nodes.filter((n) => n.selected).length);
  const { outages, openLibrary, takeDown, bringBack, duplicate, remove, addGroup } =
    useWorkspace();
  if (!node) return null;
  const single = count < 2 && isPart(node);
  const down = outages.some((outage) => outage.id === id);
  return (
    <>
      {single && (
        <Item
          icon={<Plus />}
          onSelect={() => openLibrary({ tab: "components", after: id, once: true })}>
          Add after this
        </Item>
      )}
      {single && lookOf(node.data).preset !== "client" && (
        <Item
          icon={down ? <Power /> : <PowerOff />}
          onSelect={() => (down ? bringBack(id) : takeDown(id))}>
          {down ? "Bring it back" : "Take it down for a minute"}
        </Item>
      )}
      {!isArea(node) && (
        <>
          <Item icon={<Copy />} keys={["mod", "D"]} onSelect={duplicate}>
            Duplicate
          </Item>
          <Item icon={<Group />} keys={["mod", "G"]} onSelect={addGroup}>
            Group
          </Item>
        </>
      )}
      <Divider />
      <Item icon={<Trash2 />} danger keys={["Delete"]} onSelect={remove}>
        {isArea(node) ? "Remove group, keep contents" : "Remove"}
      </Item>
    </>
  );
}

function EdgeItems({ id }: { id: string }) {
  const edge = useTopologyStore((s) => s.edges.find((item) => item.id === id));
  const updateEdgeStyle = useTopologyStore((s) => s.updateEdgeStyle);
  const { remove } = useWorkspace();
  if (!edge) return null;
  const waits = edge.data?.style !== "async";
  return (
    <>
      <Item onSelect={() => updateEdgeStyle(id, waits ? "async" : "sync")}>
        {waits ? "Don't wait for the answer" : "Wait for the answer"}
      </Item>
      <Divider />
      <Item icon={<Trash2 />} danger keys={["Delete"]} onSelect={remove}>
        Remove
      </Item>
    </>
  );
}

function CanvasItems({ at }: { at?: Point }) {
  const { openLibrary, addNote, addGroup, tidy, showAll } = useWorkspace();
  return (
    <>
      <Item
        icon={<Plus />}
        keys={["mod", "K"]}
        onSelect={() => openLibrary({ tab: "components", at, once: true })}>
        Add a component here
      </Item>
      <Item icon={<StickyNote />} onSelect={() => addNote(at)}>
        Add a note
      </Item>
      <Item icon={<Group />} onSelect={addGroup}>
        Add a group
      </Item>
      <Divider />
      <Item icon={<Wand2 />} onSelect={tidy}>
        Tidy up
      </Item>
      <Item icon={<Maximize />} onSelect={showAll}>
        Show everything
      </Item>
    </>
  );
}

export function CanvasMenu({ target }: { target: MenuTarget }) {
  const { host } = useWorkspace();
  return (
    <ContextMenu.Portal container={host}>
      <ContextMenu.Positioner className="z-50 outline-none">
        <ContextMenu.Popup className={popup}>
          {target.kind === "canvas" && <CanvasItems at={target.at} />}
          {target.kind === "node" && <NodeItems id={target.id} />}
          {target.kind === "edge" && <EdgeItems id={target.id} />}
        </ContextMenu.Popup>
      </ContextMenu.Positioner>
    </ContextMenu.Portal>
  );
}
