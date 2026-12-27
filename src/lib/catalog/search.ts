import { categories, componentCatalog, type ComponentDef } from "./components";

const labels = new Map(categories.map((item) => [item.category, item.label]));

const entries = componentCatalog.map((item) => {
  const name = item.label.toLowerCase();
  const all = [name, item.type, ...item.words, labels.get(item.category)];
  return { item, name, words: all.join(" ").toLowerCase().split(/[^\p{L}\p{N}.#]+/u) };
});

// Every word typed has to start a word of the component. Names that start with
// the search come first, then other names, then what people also call it.
export function searchCatalog(query: string): ComponentDef[] {
  const text = query.trim().toLowerCase();
  const typed = text.split(/\s+/).filter(Boolean);
  if (!typed.length) return [];
  const rank = (name: string) =>
    name === text ? 0 : name.startsWith(text) ? 1 : name.includes(text) ? 2 : 3;
  return entries
    .filter(({ words, name }) =>
      typed.every((part) => name.includes(part) || words.some((word) => word.startsWith(part))),
    )
    .sort((a, b) => rank(a.name) - rank(b.name))
    .map(({ item }) => item);
}

// What someone's own component can behave like.
const templates = [
  ["microservice", "Service"],
  ["sql-database", "Database"],
  ["cache", "Cache"],
  ["queue", "Queue"],
  ["outside-api", "Outside service"],
] as const;

export const ownKinds = templates.map(([id, kind]) => ({
  kind,
  item: componentCatalog.find((item) => item.id === id)!,
}));
