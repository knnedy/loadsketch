import { Share2 } from "lucide-react";

// Shown for the layout only. Sharing is not part of the preview.
export function ShareButton() {
  return (
    <button
      type="button"
      className="press flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium hover:bg-(--hover)">
      <Share2 className="size-3.5" />
      Share
    </button>
  );
}
