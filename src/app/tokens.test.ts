import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast, type Oklch } from "@/lib/oklch";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

function blockOf(selector: string) {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`No rule for ${selector}`);
  return css.slice(start, css.indexOf("\n}", start));
}

// Reads `--name: oklch(l c h)`. A hue of `var(--hue)` takes the one given.
function colorsOf(selector: string, hue = 0) {
  const colors = new Map<string, Oklch>();
  for (const match of blockOf(selector).matchAll(
    /--([\w-]+): oklch\(([\d.]+) ([\d.]+) ([\d.]+|var\(--hue\))\)/g,
  )) {
    const own = Number(match[4]);
    colors.set(match[1], [+match[2], +match[3], Number.isNaN(own) ? hue : own]);
  }
  return colors;
}

const themes = [
  ["light", colorsOf(":root")],
  ["dark", colorsOf(".dark")],
] as [string, Map<string, Oklch>][];

describe.each(themes)("%s", (_, colors) => {
  it.each([
    ["foreground", "canvas"],
    ["foreground", "card"],
    ["foreground", "ok-tint"],
    ["foreground", "hot-tint"],
    ["muted-foreground", "hot-tint"],
    ["hot", "hot-tint"],
    ["muted-foreground", "background"],
    ["muted-foreground", "canvas"],
    ["muted-foreground", "card"],
    ["primary-foreground", "primary"],
    ["primary", "card"],
    ["primary", "background"],
    ["warm", "background"],
    ["hot", "background"],
    ["foreground", "raised"],
    ["muted-foreground", "raised"],
    ["muted-foreground", "well"],
    ["warm", "canvas"],
    ["warm", "card"],
    ["hot", "canvas"],
    ["hot", "card"],
  ])("%s is readable on %s", (text, surface) => {
    expect(
      contrast(colors.get(text)!, colors.get(surface)!),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["deep", "deep-mark"])("white is readable on %s", (surface) => {
    expect(contrast([1, 0, 0], colors.get(surface)!)).toBeGreaterThanOrEqual(7);
  });

  it.each(["card", "raised", "well"])("the edge of a field can be seen on %s", (surface) => {
    expect(contrast(colors.get("field")!, colors.get(surface)!)).toBeGreaterThanOrEqual(3);
  });
});

describe("colour", () => {
  const hues = [240, 295, 160, 205, 345, 215];
  it.each(hues)("names are readable on a tint of hue %i", (hue) => {
    for (const theme of ["", ".dark "]) {
      const colors = colorsOf(`${theme}[data-kind]`, hue);
      expect(
        contrast(colors.get("tint-text")!, colors.get("tint")!),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});

// Light specks on black look stronger than dark ones on white, so dark has less.
it.each([
  ["light", 1.6, 1.85],
  ["dark", 1.38, 1.55],
])("dots in %s are seen but stay behind the cards", (name, least, most) => {
  const colors = themes.find(([theme]) => theme === name)![1];
  const ratio = contrast(colors.get("dot")!, colors.get("canvas")!);
  expect(ratio).toBeGreaterThan(least);
  expect(ratio).toBeLessThan(most);
});
