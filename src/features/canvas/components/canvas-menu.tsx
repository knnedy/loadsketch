"use client";

import { ContextMenu } from "@base-ui/react/context-menu";
import {
  ClipboardPaste,
  Copy,
  CopyPlus,
  Group,
  Maximize,
  Plus,
  Scissors,
  StickyNote,
  Trash2,
  Unplug,
  AlignStartVertical,
} from "lucide-react";
import { Divider, Item, popup, Submenu } from "@/components/menu";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import type { Point } from "@/lib/topology/placement";
import { isArea, isPart, lookOf } from "@/lib/topology/kinds";
import { useBreak } from "@/features/run/use-break";

export type MenuTarget =
  | { kind: "node" | "edge"; id: string }
  | { kind: "canvas"; at?: Point };

function BreakItems({ id }: { id: string }) {
  const { ways, mend } = useBreak(id);
  if (mend) return <Item icon={mend.icon} onSelect={mend.run}>{mend.label}</Item>;
  return (
    <Submenu icon={<Unplug />} label="Break it for a minute">
      {ways.map(({ label, icon, run }) => (
        <Item key={label} icon={icon} onSelect={run}>
          {label}
        </Item>
      ))}
    </Submenu>
  );
}

function NodeItems({ id }: { id: string }) {
  const node = useTopologyStore((s) => s.nodes.find((item) => item.id === id));
  const count = useTopologyStore((s) => s.nodes.filter((n) => n.selected).length);
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const readOnly = useTopologyStore((s) => s.readOnly);
  const running = useTopologyStore((s) => s.running);
  const { copy, cut, duplicate, remove, addGroup } = useDiagram();
  if (!node) return null;
  const single = count < 2 && isPart(node);
  return (
    <>
      {single && !readOnly && (
        <Item
          icon={<Plus />}
          onSelect={() => openLibrary({ tab: "components", after: id })}>
          Add after this
        </Item>
      )}
      {running && single && lookOf(node.data).preset !== "client" && <BreakItems id={id} />}
      {!readOnly && !isArea(node) && (
        <Item icon={<Group />} keys={["mod", "G"]} onSelect={addGroup}>
          Group
        </Item>
      )}
      {!readOnly && (
        <>
          {(single || !isArea(node)) && <Divider />}
          <Item icon={<Scissors />} keys={["mod", "X"]} onSelect={() => cut()}>
            Cut
          </Item>
          <Item icon={<Copy />} keys={["mod", "C"]} onSelect={() => copy()}>
            Copy
          </Item>
          <Item icon={<CopyPlus />} keys={["mod", "D"]} onSelect={duplicate}>
            Duplicate
          </Item>
        </>
      )}
      {!readOnly && (
        <>
          <Divider />
          <Item icon={<Trash2 />} danger keys={["Delete"]} onSelect={remove}>
            {isArea(node) ? "Remove group, keep contents" : "Remove"}
          </Item>
        </>
      )}
    </>
  );
}

function EdgeItems({ id }: { id: string }) {
  const edge = useTopologyStore((s) => s.edges.find((item) => item.id === id));
  const updateEdgeStyle = useTopologyStore((s) => s.updateEdgeStyle);
  const { remove } = useDiagram();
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
  const openLibrary = useTopologyStore((s) => s.openLibrary);
  const readOnly = useTopologyStore((s) => s.readOnly);
  const { addNote, addGroup, tidy, showAll, pasteFromMenu } = useDiagram();
  if (readOnly) {
    return (
      <Item icon={<Maximize />} onSelect={showAll}>
        Show everything
      </Item>
    );
  }
  return (
    <>
      <Item
        icon={<Plus />}
        keys={["mod", "K"]}
        onSelect={() => openLibrary({ tab: "components", at })}>
        Add a component here
      </Item>
      <Item icon={<StickyNote />} onSelect={() => addNote(at)}>
        Add a note
      </Item>
      <Item icon={<Group />} onSelect={addGroup}>
        Add a group
      </Item>
      <Divider />
      <Item icon={<ClipboardPaste />} keys={["mod", "V"]} onSelect={() => pasteFromMenu(at)}>
        Paste here
      </Item>
      <Divider />
      <Item icon={<AlignStartVertical />} onSelect={tidy}>
        Tidy up
      </Item>
      <Item icon={<Maximize />} onSelect={showAll}>
        Show everything
      </Item>
    </>
  );
}

export function CanvasMenu({ target }: { target: MenuTarget }) {
  return (
    <ContextMenu.Portal>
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
