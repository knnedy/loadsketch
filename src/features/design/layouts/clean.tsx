import { Canvas } from "../components/canvas";
import { AddMenu, ProjectName, Verdict, Zoom } from "../components/parts";
import { Clock, PlayButton, Scrubber, Spike } from "../components/run";
import { Settings } from "../components/settings";
import { ShareButton } from "../components/share-button";
import { useEditorContext } from "../use-editor";

export function CleanLayout() {
  const { selected, tall } = useEditorContext();
  return (
    <div className="relative h-full overflow-hidden">
      <Canvas
        fit={
          tall
            ? { top: "120px", bottom: "110px", x: "24px" }
            : { top: "90px", bottom: "110px", x: "64px" }
        }
      />
      <div className="panel absolute top-4 left-4 flex h-11 max-w-60 items-center px-4">
        <ProjectName />
      </div>
      <div className="absolute top-4 left-1/2 -translate-x-1/2 max-lg:top-17 max-sm:w-max">
        <Verdict detail={false} className="h-11 items-center rounded-xl px-3" />
      </div>
      <div className="panel absolute top-4 right-4 flex h-11 items-center p-1">
        <ShareButton />
      </div>
      {selected && (
        <aside
          key={selected.id}
          aria-label={selected.data.label}
          className="panel enter absolute top-18 right-4 w-68 p-4 max-sm:top-auto max-sm:right-3 max-sm:bottom-20 max-sm:left-3 max-sm:w-auto">
          <Settings id={selected.id} />
        </aside>
      )}
      <div className="panel absolute bottom-4 left-1/2 flex h-13 w-[min(760px,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-3 px-2">
        <AddMenu side="top" />
        <span className="h-5 w-px bg-border" />
        <PlayButton />
        <Clock />
        <Scrubber />
        <Spike className="w-44 pr-2 max-sm:hidden" />
      </div>
      <Zoom className="absolute right-4 bottom-6 max-xl:hidden" />
    </div>
  );
}
