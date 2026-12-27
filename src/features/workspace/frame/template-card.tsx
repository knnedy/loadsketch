import { DiagramPreview } from "@/components/diagram-preview";
import type { ProjectPreview } from "@/lib/topology/preview";

export const cards = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
export const shelf = "mb-2 font-semibold";

export function TemplateCard({
  name,
  description,
  preview,
  disabled,
  onAdd,
}: {
  name: string;
  description: string;
  preview: ProjectPreview | null;
  disabled?: boolean;
  onAdd: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onAdd}
      className="press flex w-full min-w-0 flex-col overflow-hidden rounded-xl border bg-(--raised) text-left hover:border-(--line) disabled:opacity-60">
      <DiagramPreview preview={preview} className="h-28 w-full shrink-0 border-b bg-(--canvas) p-2.5" />
      <span className="block w-full px-3 pt-2.5 pb-3">
        <span className="block truncate font-semibold">{name}</span>
        {description && (
          <span className="mt-0.5 block text-xs leading-4.5 text-pretty wrap-anywhere text-muted-foreground">
            {description}
          </span>
        )}
      </span>
    </button>
  );
}
