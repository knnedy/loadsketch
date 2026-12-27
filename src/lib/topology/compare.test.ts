import { describe, expect, it } from "vitest";
import { compareDesigns } from "./compare";
import { isNote, isPart, nameOf } from "./kinds";
import { sample } from "./sample";
import type { AppNode } from "./types";

const copy = () => structuredClone({ nodes: sample.nodes, edges: sample.edges });
const part = sample.nodes.find(isPart)!;

describe("what is different between two designs", () => {
  it("is nothing for a copy, even with its keys in another order", () => {
    const other = copy();
    other.nodes = other.nodes.map((node) => ({
      ...node,
      data: Object.fromEntries(Object.entries(node.data).reverse()),
    })) as AppNode[];
    expect(compareDesigns(sample, other)).toMatchObject({ same: true, onlyMoved: false });
  });

  it("names what was added and removed, whichever way it is asked", () => {
    const less = copy();
    less.nodes = less.nodes.filter((node) => node.id !== part.id);
    less.edges = less.edges.filter((edge) => edge.source !== part.id && edge.target !== part.id);
    const lost = sample.edges.length - less.edges.length;
    expect(lost).toBeGreaterThan(0);
    expect(compareDesigns(sample, less)).toMatchObject({
      removed: [nameOf(part)],
      added: [],
      linksRemoved: lost,
      same: false,
    });
    expect(compareDesigns(less, sample)).toMatchObject({
      added: [nameOf(part)],
      removed: [],
      linksAdded: lost,
    });
  });

  it("names what has another name or other settings", () => {
    const other = copy();
    other.nodes.find((node) => node.id === part.id)!.data.label = "Front door";
    expect(compareDesigns(sample, other)).toMatchObject({
      changed: ["Front door"],
      onlyMoved: false,
      same: false,
    });
  });

  it("knows when things were only moved", () => {
    const other = copy();
    other.nodes[0].position.x += 40;
    expect(compareDesigns(sample, other)).toMatchObject({ onlyMoved: true, same: false });
  });

  it("counts notes and changed links without naming them", () => {
    const other = copy();
    const note = other.nodes.find(isNote);
    if (note) note.data.text += " more";
    other.edges[0].data!.label = "Another label";
    expect(compareDesigns(sample, other)).toMatchObject({
      changed: [],
      notes: note ? 1 : 0,
      linksChanged: 1,
      same: false,
    });
  });
});
