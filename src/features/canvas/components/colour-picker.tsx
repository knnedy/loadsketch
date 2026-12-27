"use client";

import "@/components/colours.css";
import type { ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown } from "lucide-react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { inkOf, inks, paperOf, papers } from "@/lib/catalog/colors";
import type { TopologyGroupData, TopologyNoteData } from "@/lib/topology/types";

function Choices({ title, chosen, columns, children }: {
  title: string;
  chosen: string;
  columns: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-2 flex justify-between text-[13px] leading-4.5 font-medium">
        {title}
        <span className="font-normal text-muted-foreground">{chosen}</span>
      </h3>
      <div role="radiogroup" aria-label={title} className={`grid gap-1.5 ${columns}`}>{children}</div>
    </section>
  );
}

type Look = "note" | "group";

// The same colours are paper for a note, and a quieter area for a group.
const surface = (look: Look, id: string) =>
  look === "note" ? { "data-paper": id } : { "data-area": id };
const fill = "border bg-(--paper) text-(--ink) data-area:border-(--area-line) data-area:bg-(--area)";

// A small piece of it as it would be, so nothing has to be imagined.
function Swatch({ look, paper, ink, name, checked, onPick }: {
  look: Look;
  paper: string;
  ink: string;
  name: string;
  checked: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={name}
      title={name}
      {...surface(look, paper)}
      data-ink={ink}
      onClick={onPick}
      className={`${fill} press relative grid h-10 place-items-center rounded-lg border-black/12 text-[15px] font-semibold aria-checked:ring-2 aria-checked:ring-primary aria-checked:ring-offset-2 aria-checked:ring-offset-(--card)`}>
      Aa
      {checked && (
        <span className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-2.5" strokeWidth={3.5} />
        </span>
      )}
    </button>
  );
}

// The colours of a note or a group. `writing` keeps the caret where it is.
export function ColourPicker({ id, look, writing = false }: {
  id: string;
  look: Look;
  writing?: boolean;
}) {
  const data = useTopologyStore(
    (s) => s.nodes.find((node) => node.id === id)?.data as TopologyGroupData | TopologyNoteData | undefined,
  );
  const setPaper = useTopologyStore((s) => s.updateColor);
  const setInk = useTopologyStore((s) => s.updateInk);
  if (!data) return null;
  const paper = paperOf(data.color);
  const ink = inkOf(data.ink);
  const title = `Colours of the ${look}`;
  // On a dark group it is nearly white, so it can't be called black.
  const nameOf = (item: (typeof inks)[number]) =>
    look === "group" && item.id === "black" ? "Plain" : item.name;
  return (
    <Popover.Root>
      <Popover.Trigger
        title={title}
        aria-label={title}
        className="press flex h-8 items-center gap-1.5 rounded-lg px-1.5 hover:bg-(--hover) data-popup-open:bg-(--track)">
        <span
          {...surface(look, paper.id)}
          data-ink={ink}
          className={`${fill} grid h-5.5 w-7 place-items-center rounded-md border-black/12 text-xs font-semibold`}>
          Aa
        </span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" align="start" sideOffset={10} collisionPadding={8} className="z-50">
          <Popover.Popup
            initialFocus={writing ? false : undefined}
            finalFocus={writing ? false : undefined}
            onMouseDown={writing ? (event) => event.preventDefault() : undefined}
            className="panel pop w-76 max-w-[94vw] origin-(--transform-origin) space-y-4 p-4 outline-none">
            <Popover.Title className="sr-only">{title}</Popover.Title>
            <Choices title={look === "note" ? "Paper" : "Group"} chosen={paper.name} columns="grid-cols-5">
              {papers.map((item) => (
                <Swatch
                  key={item.id}
                  look={look}
                  paper={item.id}
                  ink={ink}
                  name={item.name}
                  checked={item === paper}
                  onPick={() => setPaper(id, item.key)}
                />
              ))}
            </Choices>
            <Choices title={look === "note" ? "Text" : "Name"} chosen={nameOf(inks.find((item) => item.id === ink)!)} columns="grid-cols-4">
              {inks.map((item) => (
                <Swatch
                  key={item.id}
                  look={look}
                  paper={paper.id}
                  ink={item.id}
                  name={nameOf(item)}
                  checked={item.id === ink}
                  onPick={() => setInk(id, item.id)}
                />
              ))}
            </Choices>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
