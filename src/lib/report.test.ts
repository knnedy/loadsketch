import { describe, expect, it } from "vitest";
import { LONGEST, MOST_WORDS, reportAddress } from "./report";
import { SITE } from "./site";

const read = (address: string) => {
  const { searchParams } = new URL(address);
  return { title: searchParams.get("title")!, body: searchParams.get("body")! };
};
const design = { link: `${SITE.url}/share#1abc_-`, results: "PostgreSQL runs out of room at 1:06. It gets 650/s." };
const room = (address: string) => encodeURIComponent(address).length;

describe("reportAddress", () => {
  it("opens a new issue with only the words when nothing else was chosen", () => {
    const { address, tooLarge } = reportAddress({ words: "  The database says 40% busy.\nI expected 80%. " });
    expect(address.startsWith(`${SITE.issues}/new?`)).toBe(true);
    expect(read(address)).toEqual({
      title: "The database says 40% busy.",
      body: "The database says 40% busy.\nI expected 80%.",
    });
    expect(tooLarge).toBe(false);
  });

  it("sends the design and what the results said when that was chosen", () => {
    const { body } = read(reportAddress({ words: "Odd", design }).address);
    expect(body).toContain(design.link);
    expect(body).toContain(design.results);
  });

  it("keeps names from meaning something on GitHub", () => {
    const { body } = read(reportAddress({ words: "Odd", design: { ...design, results: "```\n@someone runs out" } }).address);
    expect(body).toContain("```text\n'''\n@someone runs out\n```");
  });

  it("shortens a long title", () => {
    const { title } = read(reportAddress({ words: "wait ".repeat(40) }).address);
    expect([...title].length).toBeLessThanOrEqual(71);
    expect(title.endsWith("…")).toBe(true);
  });

  it("asks for a large design to be pasted", () => {
    const large = { ...design, link: `${SITE.url}/share#${"x".repeat(LONGEST)}` };
    const { address, tooLarge } = reportAddress({ words: "Odd", design: large });
    expect(tooLarge).toBe(true);
    expect(room(address)).toBeLessThanOrEqual(LONGEST);
    expect(read(address).body).toContain("Paste the link");
    expect(read(address).body).not.toContain("xxx");
  });

  it.each(["é", "数", "🙂", "\n", "a"])("fits with the most words of %j, and keeps the design", (letter) => {
    const words = `x${letter.repeat(MOST_WORDS)}`;
    const { address, tooLarge } = reportAddress({ words, design });
    expect(room(address)).toBeLessThanOrEqual(LONGEST);
    expect(tooLarge).toBe(false);
    expect(read(address).body).toContain(design.link);
  });
});
