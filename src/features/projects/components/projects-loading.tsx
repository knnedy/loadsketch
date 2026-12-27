import "@/components/canvas-loading.css";
import { Fragment } from "react";
import { Waypoints } from "lucide-react";
import { dots } from "@/components/diagram-preview";

const block = "rounded-md bg-(--track) motion-safe:animate-pulse";

// The shape of the page: the last project across the top, the others below.
export function ProjectsLoading() {
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex h-13 shrink-0 items-center gap-2 border-b px-5 text-sm font-semibold sm:px-8">
        <Waypoints className="size-5 text-primary" />
        Faultscape
      </div>
      <p role="status" className="sr-only">Loading your projects</p>
      <div aria-hidden className="loading-late">
        <div className={`border-b ${dots}`}>
          <div className="mx-auto w-full max-w-304 px-5 py-10 sm:px-8 sm:py-12">
            <div className={`${block} h-10 w-72 max-w-full`} />
            <div className="mt-10 flex h-64 items-center">
              {[0, 1, 2, 3].map((i) => (
                <Fragment key={i}>
                  {i > 0 && <div className={`h-px flex-1 bg-(--line) ${i > 1 ? "max-sm:hidden" : ""}`} />}
                  <div className={`h-24 w-32 rounded-2xl border bg-card sm:w-40 ${i > 1 ? "max-sm:hidden" : ""}`} />
                </Fragment>
              ))}
            </div>
          </div>
        </div>
        <div className="mx-auto grid w-full max-w-304 grid-cols-1 gap-5 px-5 pt-10 sm:grid-cols-2 sm:px-8 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="overflow-hidden rounded-2xl border bg-card">
              <div className={`aspect-16/10 ${dots}`} />
              <div className="border-t p-4">
                <div className={`${block} h-4 w-1/2`} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
