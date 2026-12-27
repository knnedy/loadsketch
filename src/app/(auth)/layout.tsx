import { Brand } from "@/components/brand";
import { dots, Drawing } from "@/components/diagram-preview";
import { ThemeButton } from "@/components/theme-button";
import { buildTemplate, templates } from "@/lib/catalog/templates";
import { buildProjectPreview } from "@/lib/topology/preview";
import type { AppEdge, AppNode } from "@/lib/topology/types";

function drawing() {
  const template = templates.find(({ id }) => id === "saas-starter")!;
  let next = 0;
  const { nodes, edges } = buildTemplate(template, () => ++next, { x: 0, y: 0 });
  return buildProjectPreview(nodes as AppNode[], edges as AppEdge[], { named: true })!;
}

const preview = drawing();

// The form has its side to itself. The picture beside it says nothing.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      <div className="flex flex-col px-5 sm:px-8">
        <header className="flex h-16 shrink-0 items-center justify-between">
          <Brand />
          <ThemeButton />
        </header>
        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-92">{children}</div>
        </main>
      </div>
      <div aria-hidden className={`m-3 ml-0 grid place-items-center rounded-2xl border p-[8%] max-lg:hidden ${dots}`}>
        <Drawing preview={preview} names="beside" tight className="max-h-[62dvh] w-full max-w-160" />
      </div>
    </div>
  );
}
