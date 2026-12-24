import Link from "next/link";
import { PartBody } from "../components/part-body";
import { designIds, designs, type DesignId } from "../designs";
import {
  clock,
  inputOf,
  readingOf,
  recordRun,
  sceneLinks,
  sceneParts,
  spikeOf,
  type PartNode,
} from "../scene";

const nodes = sceneParts.map(
  ({ id, part }): PartNode => ({
    id,
    type: "part",
    position: { x: 0, y: 0 },
    data: part,
  }),
);
const run = recordRun(inputOf(nodes, sceneLinks), spikeOf(3));

// Three moments of the same run, so the designs can be judged side by side.
const moments = [
  ["db", 48, "Working normally"],
  ["orders", 110, "Requests waiting"],
  ["db", 110, "Losing requests"],
] as const;

function Row({ id }: { id: DesignId }) {
  const design = designs[id];
  return (
    <section
      data-design={id}
      className="design overflow-hidden rounded-[16px] border lg:grid lg:grid-cols-[330px_1fr]">
      <div className="flex flex-col p-6">
        <h2 className="text-xl font-semibold">{design.name}</h2>
        <p className="mt-1.5 text-sm leading-5.5">{design.idea}</p>
        <p className="mt-2 text-sm leading-5.5 text-muted-foreground">
          {design.controls}
        </p>
        <dl className="mt-4 mb-5 space-y-1 text-[13px] leading-5">
          {[
            ["Good", design.good],
            ["Weak", design.weak],
          ].map(([name, text]) => (
            <div key={name} className="grid grid-cols-[44px_1fr]">
              <dt className="font-semibold">{name}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <Link
          href={`/design/${id}`}
          className="press mt-auto flex h-9 w-fit items-center rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90">
          Open {design.name}
        </Link>
      </div>
      <div className="flex flex-wrap items-center justify-evenly gap-x-6 gap-y-10 bg-(--canvas) px-6 py-10">
        {moments.map(([part, second, caption]) => {
          const { data } = nodes.find((node) => node.id === part)!;
          return (
            <figure key={caption} className="flex w-52 flex-col items-center">
              <div className={`flex h-32 items-center ${id === "icons" ? "pb-10" : ""}`}>
                <div style={design.node}>
                  <PartBody
                    design={id}
                    part={data}
                    reading={readingOf(
                      data.preset,
                      run.frames[second - 1].nodes[part],
                    )}
                  />
                </div>
              </div>
              <figcaption className="mt-3 text-[13px] text-muted-foreground">
                {caption}, {clock(second)}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}

export function CompareScreen() {
  return (
    <main
      data-design="clean"
      className="design min-h-[calc(100dvh-2.75rem)] px-5 py-10">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-semibold tracking-tight">
          Five simple designs
        </h1>
        <p className="mt-1.5 max-w-xl text-sm leading-5.5 text-muted-foreground">
          The same system and the same run in each. Open one to drag, connect
          and add components, then change the spike and see what breaks.
        </p>
        <div className="mt-8 space-y-5">
          {designIds.map((id) => (
            <Row key={id} id={id} />
          ))}
        </div>
      </div>
    </main>
  );
}
