"use client";

import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Tile } from "@/components/tile";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { isPart, lookOf } from "@/lib/topology/kinds";

const signs = { hot: "bg-(--hot-fill)", warm: "bg-(--warm-fill)" };

// One place in the diagram and what happened there. Pressing it goes there.
export function Place({
  id,
  name,
  detail,
  tone,
  value,
  onOpen,
  children,
}: {
  // Without one, or for a link, it gets an arrow in place of a logo.
  id?: string;
  name: string;
  detail?: string;
  tone?: keyof typeof signs;
  value?: ReactNode;
  onOpen: () => void;
  children?: ReactNode;
}) {
  const node = useTopologyStore((s) => s.nodes.find((n) => n.id === id));
  const look = node && isPart(node) ? lookOf(node.data) : null;
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-start gap-2.5 rounded-lg p-2 text-left hover:bg-(--hover)">
      {look ? (
        <Tile icon={look.icon} kind={look.kind} size={28} />
      ) : (
        <span className="grid size-7 shrink-0 place-items-center rounded-[28%] bg-(--track) text-muted-foreground">
          <ArrowRight aria-hidden className="size-3.5" />
        </span>
      )}
      <span className={`min-w-0 flex-1 ${detail || children ? "" : "self-center"}`}>
        <span className="flex items-baseline justify-between gap-3 leading-4.5">
          <span className="truncate font-medium">{name}</span>
          <span className="shrink-0">{value}</span>
        </span>
        {detail && (
          <span className="mt-0.5 flex gap-1.5 text-[13px] leading-4.5 text-muted-foreground">
            {tone && <span aria-hidden className={`mt-1.25 size-2 shrink-0 rounded-full ${signs[tone]}`} />}
            <span className="min-w-0 text-pretty">{detail}</span>
          </span>
        )}
        {children}
      </span>
    </button>
  );
}
