import { test as base, expect, type Page } from "@playwright/test";

// Every test also fails when the page reports an error, which is how a
// security header that blocks something shows itself.
export const test = base.extend<{ quiet: void }>({
  quiet: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        const text = message.text();
        // A test that asks for a missing page expects this one.
        if (message.type() === "error" && !text.includes("404")) problems.push(text);
      });
      await use();
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const cards = (page: Page) => page.locator(".react-flow__node-component");

export async function openExample(page: Page, id: string, count: number) {
  await page.goto(`/design?example=${id}`);
  await expect(cards(page)).toHaveCount(count);
}

// Each test comes from an address of its own, or the limit on attempts stops them.
export async function signUp(page: Page) {
  const part = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${part()}.${part()}.${part()}` });
  await page.goto("/sign-up?redirect=%2Fprojects");
  await page.getByLabel("Name", { exact: true }).fill("Sam Test");
  await page.getByLabel("Email", { exact: true }).fill(`sam-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("a-long-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/projects$/);
}
