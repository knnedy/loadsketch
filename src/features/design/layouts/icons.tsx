"use client";

import { Icon } from "@iconify/react";
import { Canvas } from "../components/canvas";
import { ProjectName, Verdict, Zoom } from "../components/parts";
import { Clock, PlayButton, Scrubber, Spike } from "../components/run";
import { Settings } from "../components/settings";
import { ShareButton } from "../components/share-button";
import { clock, palette, SECONDS } from "../scene";
import { useEditorContext } from "../use-editor";

export function IconsLayout() {
  const { selected, tall, add } = useEditorContext();
  return (
    <div className="relative flex h-full flex-col [--scrub-gap:var(--canvas)]">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <Canvas
          fit={
            tall
              ? { top: "110px", bottom: "110px", left: "30px", right: "110px" }
              : { top: "80px", bottom: "320px", x: "90px" }
          }
        />
        <div className="absolute top-5 left-6 max-sm:left-4">
          <ProjectName />
        </div>
        <div className="absolute top-3 left-1/2 -translate-x-1/2 max-lg:top-12 max-sm:w-max">
          <Verdict detail={false} className="items-center rounded-full px-3.5 py-2" />
        </div>
        <div className="absolute top-3 right-4">
          <ShareButton />
        </div>
        {selected && (
          <aside
            key={selected.id}
            aria-label={selected.data.label}
            className="enter absolute inset-x-3 bottom-24 z-10 mx-auto max-w-lg">
            <div className="panel p-4">
              <Settings id={selected.id} wide />
            </div>
          </aside>
        )}
        <div
          role="group"
          aria-label="Add a component"
          className="panel absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1 rounded-[22px]! p-2">
          {palette.map((part) => (
            <button
              key={part.label}
              type="button"
              title={`Add ${part.label}`}
              aria-label={`Add ${part.label}`}
              onClick={() => add(part)}
              className="press grid size-12 place-items-center rounded-2xl hover:bg-(--hover)">
              <Icon icon={part.icon} width={26} height={26} />
            </button>
          ))}
        </div>
        <Zoom className="absolute right-4 bottom-6" />
      </div>
      <div className="flex h-14 shrink-0 items-center gap-3 bg-(--canvas) px-6 max-sm:px-4">
        <PlayButton className="size-9 rounded-full" />
        <Clock />
        <Scrubber />
        <span className="w-9 text-[13px] text-muted-foreground">
          {clock(SECONDS)}
        </span>
        <Spike className="ml-2 w-44 max-sm:hidden" />
      </div>
    </div>
  );
}
