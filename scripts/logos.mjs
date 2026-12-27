// Copies the logos the catalog uses into the app, so nothing is loaded from
// another site. Run `pnpm logos` after changing an icon.
import { writeFile } from "node:fs/promises";
import { componentCatalog } from "../src/lib/catalog/components.ts";

const OUT = new URL("../src/lib/catalog/logos.json", import.meta.url);
const names = new Set([...componentCatalog.map((item) => item.icon), "lucide:box"]);

const COLOUR = /#[0-9a-f]{3,8}\b/gi;

function brightness(colour) {
  const hex = colour.length < 7 ? colour.replace(/[0-9a-f]/gi, "$&$&") : colour;
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

// A logo in one dark colour can't be seen on a dark tile, so it takes the
// colour of the text there instead.
function readable(body) {
  const colours = new Set(body.match(COLOUR)?.map((colour) => colour.toLowerCase()));
  if (body.includes("currentColor") || colours.size > 1) return body;
  if (!colours.size) return `<g fill="currentColor">${body}</g>`;
  const [only] = colours;
  return brightness(only) < 0.3 ? body.replace(COLOUR, "currentColor") : body;
}

const sets = Map.groupBy([...names].sort(), (name) => name.split(":")[0]);
const missing = [];
const collections = await Promise.all(
  [...sets].map(async ([prefix, all]) => {
    const icons = all.map((name) => name.split(":")[1]);
    const url = `https://api.iconify.design/${prefix}.json?icons=${icons.join(",")}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${prefix}: ${response.status}`);
    const { icons: found, aliases, width, height, not_found = [] } = await response.json();
    missing.push(...not_found.map((icon) => `${prefix}:${icon}`));
    for (const icon of Object.values(found)) icon.body = readable(icon.body);
    return { prefix, icons: found, aliases, width, height };
  }),
);
if (missing.length) throw new Error(`No such icon: ${missing.join(", ")}`);
await writeFile(OUT, `${JSON.stringify(collections, null, 1)}\n`);
console.log(`${names.size} logos`);
