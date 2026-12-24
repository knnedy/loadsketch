import { Icon } from "@iconify/react";
import { Canvas } from "../components/canvas";
import { AddMenu, ProjectName, Verdict, Zoom } from "../components/parts";
import { Clock, PlayButton, Scrubber, Spike } from "../components/run";
import { Settings } from "../components/settings";
import { ShareButton } from "../components/share-button";
import { readingOf } from "../scene";
import { useEditorContext } from "../use-editor";

function Rows() {
  const { nodes, frame, selected, select } = useEditorContext();
  return (
    <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
      {nodes.map(({ id, data }) => {
        const { health, load, rate, value } = readingOf(
          data.preset,
          frame?.nodes[id],
        );
        const open = selected?.id === id;
        return (
          <li
            key={id}
            data-health={health}
            className={`rounded-lg ${open ? "my-1 bg-(--hover)" : ""}`}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => select(open ? null : id)}
              className={`grid h-13 w-full grid-cols-[18px_1fr_auto] items-center gap-x-3 rounded-lg px-3 text-left text-[13px] ${open ? "" : "hover:bg-(--hover)"}`}>
              <Icon icon={data.icon} width={18} height={18} />
              <span className="min-w-0">
                <span className="block truncate font-medium">{data.label}</span>
                {load !== null && (
                  <span
                    aria-hidden
                    className="mt-1.5 block h-1 w-full overflow-hidden rounded-full bg-(--track)"
                    style={{ "--load": load } as React.CSSProperties}>
                    <span className="fill block size-full rounded-full bg-(--health)" />
                  </span>
                )}
              </span>
              <span className="min-w-20 text-right leading-4.5 whitespace-nowrap">
                <span
                  className={`block font-medium ${health === "warm" || health === "hot" ? "text-(--health-text)" : ""}`}>
                  {value}
                </span>
                {load !== null && (
                  <span className="block text-xs text-muted-foreground">
                    {rate}
                  </span>
                )}
              </span>
            </button>
            {open && (
              <div className="enter px-3 pt-1 pb-3">
                <Settings id={id} title={false} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function SidebarLayout() {
  const { tall } = useEditorContext();
  return (
    <div className="flex h-full max-sm:flex-col-reverse">
      <section
        aria-label="Components and run"
        className="z-10 flex w-80 shrink-0 flex-col border-r max-sm:h-[58%] max-sm:w-full max-sm:border-t max-sm:border-r-0">
        <div className="flex h-14 shrink-0 items-center justify-between pr-2 pl-5 max-sm:hidden">
          <ProjectName />
          <ShareButton />
        </div>
        <div className="px-2 pb-2 max-sm:pt-2">
          <Verdict sign={false} className="w-full rounded-lg px-3 py-2" />
        </div>
        <div className="flex h-10 shrink-0 items-center justify-between pr-2 pl-5 text-[13px] text-muted-foreground">
          Components
          <AddMenu className="text-foreground" />
        </div>
        <Rows />
        <div className="shrink-0 space-y-2 border-t p-4">
          <div className="flex items-center gap-3 [--scrub-gap:var(--background)]">
            <PlayButton />
            <Scrubber />
            <Clock className="text-right" />
          </div>
          <Spike className="w-full" />
        </div>
      </section>
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        <Canvas
          fit={
            tall
              ? { y: "20px", x: "20px" }
              : { y: "80px", x: "48px" }
          }
        />
        <Zoom className="absolute right-3 bottom-5" />
      </div>
    </div>
  );
}
