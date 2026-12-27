"use client";

import type { ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown } from "lucide-react";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { inkOf, inks, paperOf, papers } from "@/lib/catalog/note-colors";
import type { TopologyNoteData } from "@/lib/topology/types";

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

// A small piece of the note as it would be, so nothing has to be imagined.
function Swatch({ paper, ink, name, checked, onPick }: {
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
      data-paper={paper}
      data-ink={ink}
      onClick={onPick}
      className="press relative grid h-10 place-items-center rounded-lg border border-black/12 bg-(--paper) text-[15px] font-semibold text-(--ink) aria-checked:ring-2 aria-checked:ring-primary aria-checked:ring-offset-2 aria-checked:ring-offset-(--card)">
      Aa
      {checked && (
        <span className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-2.5" strokeWidth={3.5} />
        </span>
      )}
    </button>
  );
}

// The paper and the text of a note. `writing` keeps the caret where it is.
export function NoteColours({ id, writing = false }: { id: string; writing?: boolean }) {
  const data = useTopologyStore(
    (s) => s.nodes.find((node) => node.id === id)?.data as TopologyNoteData | undefined,
  );
  const setPaper = useTopologyStore((s) => s.updateNoteColor);
  const setInk = useTopologyStore((s) => s.updateNoteInk);
  if (!data) return null;
  const paper = paperOf(data.color);
  const ink = inkOf(data.ink);
  return (
    <Popover.Root>
      <Popover.Trigger
        title="Colours of the note"
        aria-label="Colours of the note"
        className="press flex h-8 items-center gap-1.5 rounded-lg px-1.5 hover:bg-(--hover) data-popup-open:bg-(--track)">
        <span
          data-paper={paper.id}
          data-ink={ink}
          className="grid h-5.5 w-7 place-items-center rounded-md border border-black/12 bg-(--paper) text-xs font-semibold text-(--ink)">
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
            <Popover.Title className="sr-only">Colours of the note</Popover.Title>
            <Choices title="Paper" chosen={paper.name} columns="grid-cols-5">
              {papers.map((item) => (
                <Swatch
                  key={item.id}
                  paper={item.id}
                  ink={ink}
                  name={item.name}
                  checked={item === paper}
                  onPick={() => setPaper(id, item.key)}
                />
              ))}
            </Choices>
            <Choices title="Text" chosen={inks.find((item) => item.id === ink)!.name} columns="grid-cols-4">
              {inks.map((item) => (
                <Swatch
                  key={item.id}
                  paper={paper.id}
                  ink={item.id}
                  name={item.name}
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
