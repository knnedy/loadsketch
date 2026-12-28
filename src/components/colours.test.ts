import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inkOf, inks, paperOf, papers } from "@/lib/catalog/colors";
import { contrast, type Oklch } from "@/lib/oklch";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const css = read("./colours.css");
const app = read("../app/globals.css");

function colorOf(source: string, selector: string, name: string): Oklch {
  const rule = source.slice(source.indexOf(`\n${selector} {`));
  const found = rule.slice(0, rule.indexOf("}")).match(`--${name}: oklch\\(([^)]+)\\)`);
  if (!found) throw new Error(`No --${name} in ${selector}`);
  return found[1].split(" ").map(Number) as Oklch;
}

describe.each([["light", "", ":root"], ["dark", ".dark ", ".dark"]])("in %s", (_, theme, root) => {
  const inkColor = (paper: string, ink: string) =>
    ink === "matching"
      ? colorOf(css, `[data-paper="${paper}"]`, "matching")
      : colorOf(css, `${theme}[data-ink="${ink}"]`, "ink");
  const paperColor = (id: string) => colorOf(css, `${theme}[data-paper="${id}"]`, "paper");

  it.each(papers.map(({ id }) => id))("every text colour can be read on %s paper", (id) => {
    for (const ink of inks) {
      const pair = [inkColor(id, ink.id), paperColor(id)] as const;
      expect(contrast(...pair), ink.name).toBeGreaterThanOrEqual(5.5);
      // Quieter text, such as a ticked line.
      expect(contrast(...pair, 0.86), `quiet ${ink.name}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(inkColor(id, "matching"), paperColor(id))).toBeGreaterThanOrEqual(7);
  });

  describe.each(papers.map(({ id }) => id))("on a %s group", (id) => {
    const area = colorOf(css, `${theme}[data-area="${id}"]`, "area");

    it("every colour of its name can be read", () => {
      for (const ink of inks) {
        const selector =
          ink.id === "matching"
            ? `${theme}[data-area="${id}"]`
            : theme
              ? `.dark [data-area][data-ink="${ink.id}"]`
              : `[data-ink="${ink.id}"]`;
        const name = colorOf(css, selector, ink.id === "matching" ? "matching" : "ink");
        expect(contrast(name, area), ink.name).toBeGreaterThanOrEqual(5.5);
      }
    });

    it.each(["muted-foreground", "warm", "hot"])("what a run says in %s can be read", (token) => {
      expect(contrast(colorOf(app, root, token), area)).toBeGreaterThanOrEqual(4.5);
    });

    it.skipIf(id === "white" && theme === "")("a card stands out on it", () => {
      expect(contrast(colorOf(app, root, "card"), area)).toBeGreaterThanOrEqual(1.15);
    });

    it("stays quieter than a card on it", () => {
      expect(contrast(area, colorOf(app, root, "canvas"))).toBeLessThan(1.3);
    });
  });

  it("the canvas is never the colour of a paper", () => {
    const canvas = colorOf(app, root, "canvas");
    for (const { id } of papers) {
      const [l, c, h] = paperColor(id);
      const apart = contrast([l, c, h], canvas);
      expect(theme ? apart > 6 : apart > 1.08 || c > 0.04, id).toBe(true);
    }
  });
});

describe("a colour from a file", () => {
  it("keeps the papers notes had before", () => {
    const before = ["#5A89E8", "#3DDC84", "#E8A93D", "#E85D9E", "#9B7FE8", "#4FD1D9"];
    expect(before.map((key) => paperOf(key).id)).toEqual(["blue", "green", "orange", "pink", "purple", "teal"]);
  });

  it("gets the closest paper, and matching text when its ink is unknown", () => {
    expect(paperOf("#f3cd40").id).toBe("yellow");
    expect(inkOf("url(x)")).toBe("matching");
    expect(inkOf("blue")).toBe("blue");
  });
});
