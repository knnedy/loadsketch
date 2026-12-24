"use client";

import { Check } from "lucide-react";
import { groupColorPalette } from "@/lib/catalog/group-colors";

const names = ["Blue", "Green", "Amber", "Pink", "Purple", "Cyan"];

export function Colours({
  value,
  onChange,
}: {
  value: string;
  onChange: (colour: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Colour" className="flex">
      {groupColorPalette.map((colour, i) => (
        <button
          key={colour}
          type="button"
          role="radio"
          aria-checked={colour === value}
          aria-label={names[i]}
          title={names[i]}
          onClick={() => onChange(colour)}
          className="press grid size-7 place-items-center rounded-lg hover:bg-(--hover)">
          <span
            className="grid size-4.5 place-items-center rounded-full text-black"
            style={{ background: colour }}>
            {colour === value && <Check className="size-3" strokeWidth={3} />}
          </span>
        </button>
      ))}
    </div>
  );
}
