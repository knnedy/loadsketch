import { describe, expect, it } from "vitest";
import { categories, componentCatalog } from "./components";
import file from "./logos.json";
import { ownKinds, searchCatalog } from "./search";
import { basicIds, knownIds, startGroups } from "./start";

const logos = file as unknown as {
  prefix: string;
  icons: Record<string, { body: string }>;
}[];
const shipped = new Set(
  logos.flatMap(({ prefix, icons }) =>
    Object.keys(icons).map((name) => `${prefix}:${name}`),
  ),
);
const found = (query: string) => searchCatalog(query).map((item) => item.id);

describe("the catalog", () => {
  it("opens with components that exist, each once", () => {
    const shown = startGroups.flatMap(({ items }) => items.map((item) => item.id));
    expect(shown).toEqual([...basicIds, ...knownIds]);
    expect(new Set(shown).size).toBe(shown.length);
  });

  it("has a logo in the app for every component", () => {
    const missing = componentCatalog.filter((item) => !shipped.has(item.icon));
    expect(missing.map((item) => item.label)).toEqual([]);
  });

  it("has no logo that is dark all over, which a dark tile would hide", () => {
    const light = (hex: string) =>
      Math.max(...[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)));
    const dark = logos.flatMap(({ prefix, icons }) =>
      Object.entries(icons)
        .filter(([, { body }]) => {
          const colours = body.match(/#[0-9a-f]{6}\b/gi) ?? [];
          return (
            !body.includes("currentColor") &&
            colours.length > 0 &&
            colours.every((colour) => light(colour) < 140)
          );
        })
        .map(([name]) => `${prefix}:${name}`),
    );
    expect(dark).toEqual([]);
  });

  it("gives each component its own id and name", () => {
    const { length } = componentCatalog;
    expect(new Set(componentCatalog.map((item) => item.id)).size).toBe(length);
    expect(new Set(componentCatalog.map((item) => item.label)).size).toBe(length);
  });

  it("starts with traffic", () => {
    expect(categories[0].category).toBe("client");
    expect(componentCatalog[0].id).toBe("client");
  });
});

describe("searching it", () => {
  it("puts the name people typed first", () => {
    expect(found("redis")[0]).toBe("redis");
    expect(found("queue")[0]).toBe("queue");
    expect(found("post")[0]).toBe("postgresql");
  });

  it("knows other names for things", () => {
    expect(found("k8s")).toContain("container");
    expect(found("mpesa")).toEqual(["daraja-api"]);
    expect(found("amazon queue")).toContain("sqs");
    expect(found("vector")).toContain("pinecone");
  });

  it("finds nothing for something unknown, which can then be added", () => {
    expect(found("billing thing")).toEqual([]);
    expect(found("  ")).toEqual([]);
    expect(ownKinds.every(({ item }) => item)).toBe(true);
  });
});
