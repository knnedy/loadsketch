"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { secondary } from "@/components/buttons";
import { Tile } from "@/components/tile";
import type { Published } from "../agreement";

const FIRST = 9;

// What makers publish about their own products, with the page it is on.
export function Sources({ items }: { items: Published[] }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="grid gap-x-10 sm:grid-cols-2 xl:grid-cols-3">
        {(all ? items : items.slice(0, FIRST)).map(({ id, label, icon, kind, says, url }) => (
          <li key={id} className="border-t">
            <a href={url} target="_blank" rel="noreferrer" className="group flex h-full items-start gap-3 py-3.5">
              <Tile icon={icon} kind={kind} size={32} />
              <span className="min-w-0 flex-1 text-sm leading-5">
                <span className="font-semibold underline-offset-3 group-hover:underline">{label}</span>
                <span className="block text-pretty text-muted-foreground">{says}</span>
              </span>
              <ArrowUpRight aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            </a>
          </li>
        ))}
      </ul>
      {!all && (
        <button type="button" onClick={() => setAll(true)} className={`${secondary} mt-6`}>
          Show all {items.length}
        </button>
      )}
    </>
  );
}
