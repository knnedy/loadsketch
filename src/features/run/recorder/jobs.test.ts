import { expect, it } from "vitest";
import { fromTopology } from "@/lib/simulation/from-topology";
import { resolveGraph } from "@/lib/simulation/presets";
import { findSize, recordRun } from "@/lib/simulation/recording";
import { SECONDS } from "@/lib/simulation/run-settings";
import { sample, SPIKE } from "@/lib/topology/sample";
import { createJobs, type Answer } from "./jobs";

const graph = resolveGraph(fromTopology(sample.nodes, sample.edges));
const setup = { graph, load: SPIKE, outages: [] };
const DB = "postgresql-5";

function start() {
  const answers: Answer[] = [];
  const work = createJobs((answer) => answers.push(answer));
  const kindsOf = (id: number) => [
    ...new Set(answers.filter((a) => a.id === id).map((a) => a.kind)),
  ];
  return { answers, work, kindsOf };
}

it("gives the same run as recording it in one go", async () => {
  const { answers, work } = start();
  await work({ ...setup, id: 1, kind: "record" });
  const frames = answers.flatMap((a) => (a.kind === "frames" ? a.frames : []));
  const expected = recordRun(graph, SPIKE);
  expect(frames).toHaveLength(SECONDS);
  expect(frames).toEqual(expected.frames);
  expect(answers.at(-1)).toMatchObject({
    kind: "run",
    run: { summary: expected.summary },
  });
});

it("drops older work when the diagram changes, and nothing newer", async () => {
  const { work, kindsOf } = start();
  void work({ ...setup, id: 1, kind: "record" });
  void work({ ...setup, id: 2, kind: "size", key: "capacity", node: DB });
  void work({ ...setup, id: 3, kind: "record" });
  await work({ ...setup, id: 4, kind: "size", key: "capacity", node: DB });
  expect(kindsOf(1)).toEqual(["dropped"]);
  expect(kindsOf(2)).toEqual(["dropped"]);
  expect(kindsOf(3)).toEqual(["frames", "run"]);
  expect(kindsOf(4)).toEqual(["size"]);
});

it("finds a size without dropping the recording before it", async () => {
  const { answers, work, kindsOf } = start();
  void work({ ...setup, id: 1, kind: "record" });
  await work({ ...setup, id: 2, kind: "size", key: "capacity", node: DB });
  expect(kindsOf(1)).toEqual(["frames", "run"]);
  expect(answers.at(-1)).toEqual({
    id: 2,
    kind: "size",
    size: findSize("capacity", DB, graph, SPIKE),
  });
});
