"use client";

import { Menu } from "@base-ui/react/menu";
import { ChevronDown } from "lucide-react";
import { Choices, popup } from "@/components/menu";
import { useDesigns } from "../use-designs";

const ALL = "all";
// More than this don't fit beside each other.
const IN_A_ROW = 3;

// Says which of the designs on the canvas a run is about, above everything it
// says about it. Not there when there is only one.
export function DesignSwitch() {
  const { designs, tested, test } = useDesigns();
  if (!designs.length) return null;
  const options = [
    ...designs.map(({ mark, name }) => ({ value: String(mark), label: name })),
    { value: ALL, label: designs.length === 2 ? "Both together" : "All together" },
  ];
  const value = tested ? String(tested.mark) : ALL;
  const choose = (next: string) => next !== value && test(next === ALL ? ALL : Number(next));
  const row = designs.length <= IN_A_ROW;
  return (
    <div className="design-switch @container border-b">
      <div className="flex h-10 items-center gap-1 px-4">
        <span className="mr-1 shrink-0 text-muted-foreground">Testing</span>
        {row && (
          <div role="group" aria-label="What to test" className="flex min-w-0 gap-1 @max-xl:hidden">
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={option.value === value}
                title={option.value === ALL ? "Adds up the requests of all designs" : option.label}
                onClick={() => choose(option.value)}
                className="press h-7 min-w-0 truncate rounded-md px-2.5 font-medium text-muted-foreground hover:bg-(--hover) hover:text-foreground aria-pressed:bg-primary/12 aria-pressed:font-semibold aria-pressed:text-primary">
                {option.label}
              </button>
            ))}
          </div>
        )}
        <Menu.Root modal={false}>
          <Menu.Trigger
            title="Choose what to test"
            className={`press flex h-7.5 min-w-0 items-center gap-1.5 rounded-lg px-2 font-semibold hover:bg-(--hover) data-popup-open:bg-(--hover) ${row ? "@xl:hidden" : ""}`}>
            <span className="truncate">{options.find((option) => option.value === value)!.label}</span>
            <ChevronDown aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner side="top" align="start" sideOffset={10} collisionPadding={12} className="z-50 outline-none">
              <Menu.Popup className={popup}>
                <Choices label="What to test" value={value} options={options} onChange={choose} />
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        {!tested && (
          <p className="ml-auto truncate pl-4 text-xs text-muted-foreground @max-3xl:hidden">Their requests are added up.</p>
        )}
      </div>
    </div>
  );
}
