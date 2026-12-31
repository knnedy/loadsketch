import { dots } from "@/components/diagram-preview";
import { NewProjectButton } from "./new-project-button";
import { Examples } from "./examples";

export function EmptyProjects() {
  return (
    <main className="flex-1">
      {/* An empty canvas, which is what the button opens. */}
      <div className={`border-b ${dots}`}>
        <div className="mx-auto w-full max-w-440 px-5 py-14 sm:px-8 sm:py-20">
          <div className="relative isolate w-fit">
            <div aria-hidden className="absolute -inset-8 -z-10 bg-(--canvas) opacity-85 blur-2xl" />
            <h1 className="text-display font-semibold tracking-tighter text-balance">
              What do you want to design?
            </h1>
            <p className="mt-3 max-w-130 text-base text-pretty text-muted-foreground">
              Draw a system on an empty canvas. When you want to know if it
              holds, run traffic through it and see what breaks.
            </p>
            <NewProjectButton className="mt-7 h-11! px-5! max-sm:w-full" />
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-440 px-5 py-14 sm:px-8 sm:py-20">
        <Examples />
      </div>
    </main>
  );
}
