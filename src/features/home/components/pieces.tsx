import { dots } from "@/components/diagram-preview";
import { Tile } from "@/components/tile";
import { componentCatalog } from "@/lib/catalog/components";
import { kindOf } from "@/lib/topology/kinds";

const ROWS = 5;
const IN_ROW = 15;

// The ones with a logo of their own, a few of each kind in turn, so that
// neighbours differ.
function pick() {
  const kinds = new Map<string, typeof componentCatalog>();
  for (const item of componentCatalog) {
    if (item.icon.startsWith("lucide")) continue;
    kinds.set(item.category, [...(kinds.get(item.category) ?? []), item]);
  }
  const mixed: typeof componentCatalog = [];
  const lists = [...kinds.values()];
  for (let i = 0; mixed.length < ROWS * IN_ROW && i < 40; i++) {
    for (const list of lists) if (list[i]) mixed.push(list[i]);
  }
  return Array.from({ length: ROWS }, (_, row) =>
    mixed.filter((_, i) => i % ROWS === row).slice(0, IN_ROW),
  );
}

const rows = pick();

// What there is to draw with, laid out on the canvas like pieces on a table.
export function Pieces() {
  return (
    <section className={`overflow-hidden border-y py-16 sm:py-24 ${dots}`}>
      <div className="mx-auto w-full max-w-440 px-5 sm:px-8">
        <h2 className="w-fit max-w-240 bg-(--canvas) text-display font-semibold tracking-tighter text-balance">
          {componentCatalog.length} components, by the names you know
        </h2>
      </div>
      <div aria-hidden className="mt-10 flex flex-col gap-3 sm:mt-14 sm:gap-4">
        {rows.map((row, i) => (
          <div key={i} className="flex w-max gap-3 sm:gap-4" style={{ marginLeft: [-40, -150, -84, -190, -20][i] }}>
            {row.map(({ id, label, icon, category }) => (
              <div key={id} className="flex h-14 shrink-0 items-center gap-3 rounded-xl border bg-card pr-5 pl-3 text-sm font-semibold whitespace-nowrap shadow-low sm:h-16 sm:text-base">
                <Tile icon={icon} kind={kindOf(category)} size={36} />
                {label}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
