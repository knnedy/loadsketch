import "@/components/canvas-loading.css";
import { Fragment } from "react";
import { Brand } from "@/components/brand";
import { dots } from "@/components/diagram-preview";

const block = "rounded-md bg-(--track) motion-safe:animate-pulse";

// The shape of the page: the last project across the top, the others below.
export function ProjectsLoading() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="shrink-0 border-b">
        <div className="mx-auto flex h-14 w-full max-w-440 items-center px-5 sm:px-8">
          <Brand />
        </div>
      </header>
      <p role="status" className="sr-only">Loading your projects</p>
      <div aria-hidden className="loading-late">
        <div className={`border-b ${dots}`}>
          <div className="mx-auto w-full max-w-440 grid gap-x-12 gap-y-7 px-5 py-8 sm:px-8 sm:py-10 lg:min-h-96 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:items-center">
            <div>
              <div className={`${block} h-10 w-64 max-w-full`} />
              <div className={`${block} mt-6 h-11 w-36`} />
            </div>
            <div className="flex h-60 items-center">
              {[0, 1, 2, 3].map((i) => (
                <Fragment key={i}>
                  {i > 0 && <div className={`h-px flex-1 bg-(--line) ${i > 1 ? "max-sm:hidden" : ""}`} />}
                  <div className={`h-24 w-32 rounded-2xl border bg-card sm:w-40 ${i > 1 ? "max-sm:hidden" : ""}`} />
                </Fragment>
              ))}
            </div>
          </div>
        </div>
        <div className="mx-auto grid w-full max-w-440 grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-5 px-5 pt-10 sm:px-8">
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
