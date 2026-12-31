import type { Page } from "@playwright/test";
import { cards, everywhere, expect, openExample, test } from "./test";

async function linkTo(page: Page) {
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const field = page.getByRole("dialog").getByLabel("Share link");
  await expect(field).toHaveValue(/\/share#1/);
  return field.inputValue();
}

test("a design is shared without an account, and nothing goes to a server", everywhere, async ({ page, browser, browserName, context }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openExample(page, "chat-app", 8);
  const link = await linkTo(page);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();

  const stranger = await (await browser.newContext()).newPage();
  const asked: string[] = [];
  stranger.on("request", (request) => asked.push(request.url() + (request.postData() ?? "")));
  await stranger.goto(link);
  await expect(cards(stranger)).toHaveCount(8);
  await expect(stranger.getByRole("banner").getByRole("heading", { name: "Chat app" })).toBeVisible();
  await expect(stranger.getByText("View only")).toBeVisible();
  await stranger.getByRole("button", { name: "Make a copy" }).click();
  await expect(stranger).toHaveURL(/\/design$/);
  await expect(cards(stranger)).toHaveCount(8);
  const design = link.split("#")[1].slice(0, 40);
  expect(asked.filter((text) => text.includes(design))).toEqual([]);
  await stranger.context().close();
});

test("a link that was cut off says so", async ({ page }) => {
  await openExample(page, "resilient-api", 4);
  const link = await linkTo(page);
  await page.goto("/");
  await page.goto(link.slice(0, -40));
  await expect(page.getByRole("heading", { name: "This link doesn’t work" })).toBeVisible();
});

test("signing up on the way to a copy comes back to the shared design", async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.9.${Math.floor(Math.random() * 254) + 1}.7` });
  await openExample(page, "chat-app", 8);
  const link = await linkTo(page);
  await page.keyboard.press("Escape");
  // Work of their own, which a copy would replace.
  await openExample(page, "resilient-api", 4);
  await page.getByRole("button", { name: "Note", exact: true }).click();
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await page.goto(link);
  await page.getByRole("button", { name: "Make a copy" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sam Test");
  await page.getByLabel("Email", { exact: true }).fill(`sam-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("a-long-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/share$/);
  await expect(page.getByRole("banner").getByRole("heading", { name: "Chat app" })).toBeVisible();
  await page.getByRole("button", { name: "Make a copy" }).click();
  await expect(page).toHaveURL(/\/projects\/[\w-]{36}$/);
  await expect(cards(page)).toHaveCount(8);
});
