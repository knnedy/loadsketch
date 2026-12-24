import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = ["./studio.css", "./concepts/concepts.css"]
  .map((file) => readFileSync(new URL(file, import.meta.url), "utf8"))
  .join("\n");

function tokensOf(selector: string) {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("\n}", start));
  const tokens = new Map<string, [number, number, number]>();
  for (const match of block.matchAll(
    /--([\w-]+): oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/g,
  )) {
    tokens.set(match[1], [+match[2], +match[3], +match[4]]);
  }
  // Tokens that point at another token take its colour.
  for (const [, name, source] of block.matchAll(
    /--([\w-]+): var\(--([\w-]+)\)/g,
  )) {
    const color = tokens.get(source);
    if (color) tokens.set(name, color);
  }
  return tokens;
}

function luminance([l, c, h]: [number, number, number]) {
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

const light = tokensOf(".studio");
const dark = new Map([...light, ...tokensOf(".dark .studio")]);

const conceptOf = (id: string): [string, typeof light] => [
  id,
  new Map([...light, ...tokensOf(`.studio .concept[data-concept="${id}"]`)]),
];

describe.each([
  conceptOf("reservoir"),
  conceptOf("swarm"),
  conceptOf("model"),
  ["light", light],
  ["dark", dark],
])("%s text contrast", (_, tokens) => {
  it.each([
    ["foreground", "canvas"],
    ["foreground", "card"],
    ["muted-foreground", "background"],
    ["muted-foreground", "canvas"],
    ["muted-foreground", "card"],
    ["muted-foreground", "raised"],
    ["primary-foreground", "primary"],
    ["warm", "card"],
    ["hot", "card"],
    ["hot", "raised"],
  ])("%s on %s is at least 4.5:1", (text, surface) => {
    const [a, b] = [tokens.get(text)!, tokens.get(surface)!].map(luminance);
    expect(
      (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
