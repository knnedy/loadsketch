"use client";

import { Icon } from "@iconify/react";
import { Canvas } from "../components/canvas";
import { AddMenu, ProjectName, Verdict, Zoom } from "../components/parts";
import { Clock, PlayButton, Scrubber, Spike } from "../components/run";
import { Settings } from "../components/settings";
import { ShareButton } from "../components/share-button";
import { palette } from "../scene";
import { useEditorContext } from "../use-editor";

export function ColourLayout() {
  const { selected, tall, add } = useEditorContext();
  return (
    <div className="relative h-full overflow-hidden">
      <Canvas
        fit={
          tall
            ? { top: "120px", bottom: "110px", x: "24px" }
            : { top: "100px", bottom: "110px", left: "204px", right: "48px" }
        }
      />
      <div className="absolute top-5 left-5">
        <ProjectName />
      </div>
      <div className="absolute top-3.5 left-1/2 -translate-x-1/2 max-lg:top-13 max-sm:w-max">
        <Verdict detail={false} className="items-center rounded-full px-3.5 py-2" />
      </div>
      <div className="absolute top-3.5 right-4">
        <ShareButton />
      </div>
      <div
        role="group"
        aria-label="Add a component"
        className="absolute top-1/2 left-5 w-34 -translate-y-1/2 space-y-1.5 max-sm:hidden">
        {palette.map((part) => (
          <button
            key={part.label}
            type="button"
            data-kind={part.kind}
            aria-label={`Add ${part.label}`}
            onClick={() => add(part)}
            className="press flex h-9.5 w-full items-center gap-2 rounded-[12px] bg-(--tint) px-2 text-[13px] font-medium text-(--tint-text) hover:bg-(--tint-line)">
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-white text-neutral-800">
              <Icon icon={part.icon} width={15} height={15} />
            </span>
            <span className="truncate">{part.label.replace(" server", "")}</span>
          </button>
        ))}
      </div>
      {selected && (
        <aside
          key={selected.id}
          aria-label={selected.data.label}
          className="panel enter absolute top-17 right-4 w-68 p-4 max-sm:top-auto max-sm:right-3 max-sm:bottom-20 max-sm:left-3 max-sm:w-auto">
          <Settings id={selected.id} />
        </aside>
      )}
      <div className="panel absolute bottom-4 left-1/2 flex h-13 w-[min(620px,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-3 rounded-full! px-2 pr-5">
        <PlayButton className="size-9 rounded-full" />
        <Clock />
        <Scrubber />
        <Spike className="w-44 max-sm:hidden" />
        <span className="-mr-3 sm:hidden">
          <AddMenu side="top" className="rounded-full!" />
        </span>
      </div>
      <Zoom className="absolute right-4 bottom-6 max-xl:hidden" />
    </div>
  );
}
