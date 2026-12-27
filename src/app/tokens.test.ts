import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Color = [number, number, number];

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

function blockOf(selector: string) {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`No rule for ${selector}`);
  return css.slice(start, css.indexOf("\n}", start));
}

// Reads `--name: oklch(l c h)`. A hue of `var(--hue)` takes the one given.
function colorsOf(selector: string, hue = 0) {
  const colors = new Map<string, Color>();
  for (const match of blockOf(selector).matchAll(
    /--([\w-]+): oklch\(([\d.]+) ([\d.]+) ([\d.]+|var\(--hue\))\)/g,
  )) {
    const own = Number(match[4]);
    colors.set(match[1], [+match[2], +match[3], Number.isNaN(own) ? hue : own]);
  }
  return colors;
}

function luminance([l, c, h]: Color) {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clip = (value: number) => Math.min(1, Math.max(0, value));
  return (
    0.2126 * clip(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S) +
    0.7152 * clip(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S) +
    0.0722 * clip(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S)
  );
}

function contrast(one: Color, two: Color) {
  const [a, b] = [luminance(one), luminance(two)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const themes = [
  ["light", colorsOf(":root")],
  ["dark", colorsOf(".dark")],
] as [string, Map<string, Color>][];

describe.each(themes)("%s", (_, colors) => {
  it.each([
    ["foreground", "canvas"],
    ["foreground", "card"],
    ["foreground", "ok-tint"],
    ["foreground", "hot-tint"],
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
});

describe("colour", () => {
  const hues = [240, 295, 160, 205, 345, 262];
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
