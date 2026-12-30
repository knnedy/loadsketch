export interface Kept {
  projects: number;
  templates: number;
}

export interface WaysIn {
  password: boolean;
  // The connection, when there is one.
  google: string | null;
}

const some = (count: number, one: string) => `${count.toLocaleString("en")} ${one}${count === 1 ? "" : "s"}`;

export const listOf = ({ projects, templates }: Kept) =>
  [projects && some(projects, "project"), templates && some(templates, "template")].filter(Boolean).join(" and ");
