"use client";

import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Section } from "@/components/controls";
import { Tile } from "@/components/tile";
import { useDiagram } from "@/features/diagram/diagram-actions";
import { useTopologyStore } from "@/features/diagram/store/topology-provider";
import { useRun, useShare } from "@/features/run/run-provider";
import { perSecond } from "@/lib/simulation/recording";
import { isPart, lookOf, nameOf } from "@/lib/topology/kinds";

const FIRST_SHOWN = 5;

// One link, by what is at its other end. Pressing it opens the link.
function Row({ id, other, sends }: { id: string; other: string; sends: boolean }) {
  const node = useTopologyStore((s) => s.nodes.find((item) => item.id === other));
  const now = useRun((s) => s.run.frames[s.second - 1]?.edges[id]);
  const { share } = useShare(id);
  const { select } = useDiagram();
  if (!node) return null;
  const look = isPart(node) ? lookOf(node.data) : null;
  const part = share < 0.995 ? `${Number((share * 100).toPrecision(2))}%` : "";
  return (
    <li>
      <button
        type="button"
        title={`Open the link ${sends ? "to" : "from"} ${nameOf(node)}`}
        onClick={() => select([], [id])}
        className="group/row flex h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left hover:bg-(--hover)">
        {look && <Tile icon={look.icon} kind={look.kind} size={26} />}
        <span className="min-w-0 flex-1 truncate font-medium">{nameOf(node)}</span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {now?.part === 0 ? "unused" : now ? perSecond(now.flow) : sends && part}
        </span>
        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground opacity-50 group-hover/row:opacity-100" />
      </button>
    </li>
  );
}

function Links({
  id,
  way,
  title,
  empty,
  children,
}: {
  id: string;
  way: "in" | "out";
  title: string;
  empty: string;
  // Shown under several links, where there is something to choose.
  children?: ReactNode;
}) {
  const sends = way === "out";
  const links = useTopologyStore(
    useShallow((s) => s.edges.filter((edge) => (sends ? edge.source : edge.target) === id)),
  );
  const [all, setAll] = useState(false);
  const hidden = all ? 0 : Math.max(0, links.length - FIRST_SHOWN);
  return (
    <div>
      <h4 className="text-xs leading-4.5 text-muted-foreground">{links.length ? title : empty}</h4>
      {links.length > 0 && (
        <ul className="-mx-2 mt-0.5">
          {links.slice(0, links.length - hidden).map((edge) => (
            <Row key={edge.id} id={edge.id} other={sends ? edge.target : edge.source} sends={sends} />
          ))}
          {hidden > 0 && (
            <li>
              <button
                type="button"
                onClick={() => setAll(true)}
                className="h-9 rounded-lg px-2 text-primary hover:underline">
                Show {hidden} more
              </button>
            </li>
          )}
        </ul>
      )}
      {links.length > 1 && children && <div className="mt-2">{children}</div>}
    </div>
  );
}

// Who a component gets requests from and sends them to. Each row opens a link.
export function Connections({
  id,
  what,
  source,
  children,
}: {
  id: string;
  what: "requests" | "messages";
  source: boolean;
  children?: ReactNode;
}) {
  return (
    <Section title="Connections">
      {!source && (
        <Links id={id} way="in" title={`Gets ${what} from`} empty="Nothing reaches it yet. Drag a link from another component to it." />
      )}
      <Links id={id} way="out" title={`Sends ${what} to`} empty="Calls nothing else. Drag from the dot on its side to link it.">
        {children}
      </Links>
    </Section>
  );
}
