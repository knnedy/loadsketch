import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { secondary } from "@/components/controls";
import { dots, Drawing } from "@/components/diagram-preview";
import { RelativeTime } from "@/components/relative-time";
import { formatPreviewCounts } from "@/lib/topology/preview";
import { ProjectActions } from "./project-actions";
import type { ProjectItem } from "./project-card";

// Wider than this, a diagram goes under the title. Otherwise it goes beside it.
const WIDE = 2.6;

// The project someone worked on last, drawn across the page.
export function LastProject({ id, name, updatedAt, preview }: ProjectItem) {
  if (!preview) return null;
  const wide = preview.bounds.width / preview.bounds.height > WIDE;
  // No dots behind the title, wherever it is.
  const clear = wide
    ? "from-(--canvas) from-35% to-transparent to-60%"
    : "from-(--canvas) from-35% to-transparent to-60% lg:bg-linear-to-r lg:from-25% lg:to-45%";
  return (
    <section aria-labelledby="last" className={`border-b ${dots}`}>
      <div className={`bg-linear-to-b ${clear}`}>
        <div
          className={`mx-auto w-full max-w-304 px-5 pt-8 pb-10 sm:px-8 sm:pt-10 sm:pb-12 ${wide ? "" : "lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,11fr)] lg:items-center lg:gap-10"}`}>
          <div
            className={`flex justify-between gap-4 max-sm:flex-col sm:items-end ${wide ? "" : "lg:flex-col lg:items-stretch lg:gap-6"}`}>
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-primary">Pick up where you left off</p>
              <h1
                id="last"
                className="mt-1 line-clamp-2 pb-1 text-[28px] leading-9 font-semibold tracking-tight text-balance wrap-anywhere sm:text-4xl sm:leading-11">
                {name}
              </h1>
              <p className="text-[13px] text-muted-foreground">
                Edited <RelativeTime date={updatedAt} /> · {formatPreviewCounts(preview)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Link href={`/projects/${id}`} className={`${secondary} max-sm:flex-1`}>
                Open project
                <ArrowRight />
              </Link>
              <ProjectActions id={id} name={name} preview={preview} />
            </div>
          </div>
          <Link
            href={`/projects/${id}`}
            tabIndex={-1}
            aria-hidden
            className={`mt-8 block sm:mt-10 ${wide ? "" : "lg:mt-0"}`}>
            <Drawing
              preview={preview}
              names={wide ? "beside" : "under"}
              className={`w-full ${wide ? "max-h-84" : "max-h-84 lg:max-h-96"}`}
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
