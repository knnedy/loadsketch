"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { Search } from "lucide-react";
import {
  componentCatalog,
  getAnnotation,
  getCategoryDef,
} from "@/lib/catalog/components";
import { formatRateCompact } from "@/lib/simulation/capacity";
import { presetFor } from "@/lib/simulation/catalog-presets";
import { PRESETS } from "@/lib/simulation/presets";
import type { Reading } from "../machines";
import { machineOf } from "../reading";
import { slotsOf } from "../scene";
import { Machine } from "./machine";

const MAX_RESULTS = 60;

function sampleFor(preset: keyof typeof PRESETS): Reading {
  const config = { id: preset, ...PRESETS[preset] };
  return {
    load: 0.55,
    offered: 1,
    losing: false,
    waiting: config.buffer * 0.3,
    buffer: config.buffer,
    slots: slotsOf(config),
    hitRatio: config.hitRatio,
    lanes: 3,
    history: Array.from({ length: 40 }, (_, i) => 6 + 3 * Math.sin(i / 4)),
  };
}

// Type to find a component and see how it works before placing it.
export function QuickAdd({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const wanted = query.trim().toLowerCase();
  const results = componentCatalog
    .filter((item) =>
      `${item.label} ${getCategoryDef(item.category).label}`
        .toLowerCase()
        .includes(wanted),
    )
    .slice(0, MAX_RESULTS);
  const current = results[Math.min(index, results.length - 1)];
  const preset = current && presetFor(current.id, current.category);

  function move(step: number) {
    const next = Math.min(results.length - 1, Math.max(0, index + step));
    setIndex(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Add a component"
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && onClose()}
      className="floating m-auto mt-[14vh] w-[min(680px,calc(100vw-2rem))] overflow-hidden rounded-2xl p-0 text-foreground">
      <label className="flex h-13 items-center gap-3 border-b border-border px-4">
        <Search className="size-4 text-muted-foreground" />
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              move(event.key === "ArrowDown" ? 1 : -1);
            }
            if (event.key === "Enter") onClose();
          }}
          placeholder="Add a component"
          aria-label="Find a component"
          className="flex-1 bg-transparent text-[15px] outline-none! placeholder:text-muted-foreground"
        />
      </label>
      <div className="grid h-80 sm:grid-cols-[1fr_260px]">
        <ul
          ref={list}
          className="min-h-0 overflow-y-auto p-1.5 [scrollbar-width:thin]">
          {results.map((item, i) => (
            <li key={item.id}>
              <button
                type="button"
                tabIndex={-1}
                aria-current={item === current}
                onPointerMove={() => i !== index && setIndex(i)}
                onClick={onClose}
                className="flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-left text-[13.5px] aria-[current=true]:bg-[var(--hover)]">
                <Icon icon={item.icon} className="size-4 shrink-0" />
                <span className="truncate">{item.label}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {getCategoryDef(item.category).label}
                </span>
              </button>
            </li>
          ))}
          {results.length === 0 && (
            <li className="p-3 text-[13.5px] text-muted-foreground">
              Nothing matches “{query}”. Try a type, like cache or queue.
            </li>
          )}
        </ul>
        {current && preset && (
          <div className="hidden border-l border-border p-4 sm:block">
            <Machine
              kind={machineOf[preset]}
              reading={sampleFor(preset)}
              width={228}
              height={96}
              moving
            />
            <h3 className="mt-4 text-[15px] font-medium">{current.label}</h3>
            <p className="mt-1 text-[13px] leading-5 text-muted-foreground first-letter:uppercase">
              {getAnnotation(current)}.
            </p>
            <p className="mt-3 text-[13px] leading-5 text-muted-foreground">
              {Number.isFinite(PRESETS[preset].capacity)
                ? `Starts at ${formatRateCompact(PRESETS[preset].capacity)} requests a second.`
                : "No limit of its own."}
            </p>
          </div>
        )}
      </div>
    </dialog>
  );
}
