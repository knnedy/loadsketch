import { Canvas } from "../components/canvas";
import { AddMenu, ProjectName, Verdict, Zoom } from "../components/parts";
import { Clock, PlayButton, Scrubber, Spike } from "../components/run";
import { ShareButton } from "../components/share-button";
import { useEditorContext } from "../use-editor";

export function MeterLayout() {
  const { tall } = useEditorContext();
  return (
    <div className="flex h-full flex-col">
      <header className="relative z-10 flex h-14 shrink-0 items-center gap-3 border-b px-4 max-sm:h-auto max-sm:flex-wrap max-sm:gap-y-1 max-sm:py-2">
        <ProjectName />
        <AddMenu className="ml-2 max-sm:ml-auto" />
        <div className="mx-auto flex w-full max-w-2xl min-w-0 flex-1 items-center gap-3 max-sm:order-last max-sm:max-w-none max-sm:basis-full">
          <PlayButton />
          <Clock />
          <Scrubber />
          <Spike className="w-44 max-md:hidden" />
        </div>
        <ShareButton />
      </header>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <Canvas
          fit={
            tall
              ? { top: "90px", bottom: "24px", x: "24px" }
              : { top: "90px", bottom: "90px", x: "64px" }
          }
        />
        <div className="absolute top-3 left-2">
          <Verdict sign={false} className="rounded-lg px-2.5 py-1.5" />
        </div>
        <Zoom className="absolute right-3 bottom-5" />
      </div>
    </div>
  );
}
