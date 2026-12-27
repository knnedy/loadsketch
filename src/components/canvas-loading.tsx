import "./canvas-loading.css";
import { LoaderCircle } from "lucide-react";
import { Brand } from "./brand";
import { dots } from "./diagram-preview";

// The frame of a diagram, before the diagram itself is there.
export function CanvasLoading({
  name,
  words = "never",
  doing = "Opening the diagram",
}: {
  name?: string;
  words?: "wide" | "never";
  doing?: string;
}) {
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-1.5 border-b px-3">
        <Brand words={words} />
        {name && (
          <>
            <span aria-hidden className="h-6 w-px shrink-0 bg-border max-sm:hidden" />
            {/* Where the name will be, with room for the line under it. */}
            <span className="truncate px-1.5 pb-4 text-sm leading-6 font-semibold sm:ml-1.5">{name}</span>
          </>
        )}
      </header>
      <div className={`grid flex-1 place-items-center ${dots}`}>
        <p role="status" className="loading-late panel flex h-10 items-center gap-2 px-4 text-[13px] font-medium">
          <LoaderCircle className="size-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
          {doing}
        </p>
      </div>
    </div>
  );
}
