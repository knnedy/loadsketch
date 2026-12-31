import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { secondary } from "@/components/controls";
import { dots, Drawing } from "@/components/diagram-preview";
import { RelativeTime } from "@/components/relative-time";
import { formatPreviewCounts } from "@/lib/topology/preview";
import { ProjectActions } from "./project-actions";
import type { ProjectItem } from "./project-card";

// A longer name is set smaller, so all of it can be read.
const LONG = 22;

// The project someone worked on last: its name and the way back into it on the
// left, and the design itself in the rest of the width.
export function LastProject({ id, name, updatedAt, preview }: ProjectItem) {
  if (!preview) return null;
  return (
    <section aria-labelledby="last" className={`border-b ${dots}`}>
      {/* No dots behind the words. */}
      <div className="bg-linear-to-b from-(--canvas) from-35% to-transparent to-60% lg:bg-linear-to-r lg:from-20% lg:to-32%">
        <div className="mx-auto grid w-full max-w-440 gap-x-12 gap-y-7 px-5 py-8 sm:px-8 sm:py-10 lg:min-h-96 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:items-center">
          <div className="min-w-0">
            <p className="text-sm font-medium text-primary">Pick up where you left off</p>
            <h1
              id="last"
              className={`mt-1.5 line-clamp-4 pb-1 font-semibold tracking-tighter text-balance wrap-anywhere ${name.length > LONG ? "text-title" : "text-display"}`}>
              {name}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Edited <RelativeTime date={updatedAt} />
              <br />
              {formatPreviewCounts(preview)}
            </p>
            <div className="mt-6 flex items-center gap-1.5">
              <Link href={`/projects/${id}`} className={`${secondary} h-11! px-5! max-sm:flex-1`}>
                Open project
                <ArrowRight />
              </Link>
              <ProjectActions id={id} name={name} preview={preview} />
            </div>
          </div>
          <Link href={`/projects/${id}`} tabIndex={-1} aria-hidden className="block min-w-0">
            <Drawing preview={preview} names="under" className="max-h-60 w-full lg:max-h-88" />
          </Link>
        </div>
      </div>
    </section>
  );
}
