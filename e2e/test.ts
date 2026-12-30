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
        // Tests ask for missing pages, and give wrong passwords.
        const expected = text.includes("404") || (/\b40[01]\b/.test(text) && message.location().url.includes("/api/auth/"));
        if (message.type() === "error" && !expected) problems.push(text);
      });
      await use();
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

// Browsers differ here, so these run in all of them. The rest only runs in Chromium.
export const everywhere = { tag: "@everywhere" };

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
  const email = `sam-${crypto.randomUUID()}@example.test`;
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a-long-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  return email;
}
