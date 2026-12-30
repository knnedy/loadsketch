import { cards, expect, signUp, test } from "./test";

test("the running example opens in the canvas with what was changed", async ({ page }) => {
  await page.goto("/");
  await expect(cards(page)).toHaveCount(8);
  const open = page.getByRole("link", { name: "Open this one" });
  await page.getByRole("button", { name: "Find the right size" }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: /^Read copies/ }).click({ timeout: 30_000 });
  await open.click();
  await expect(page).toHaveURL(/\/design$/);
  await expect(page.getByText("URL shortener").first()).toBeVisible();
  await expect(cards(page)).toHaveCount(8);
  await expect(page.locator(".react-flow__node-note")).toHaveCount(1);
  // It opens as a design. The traffic comes along for when it is run.
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByRole("region", { name: "Results" })).toContainText("Everything keeps up");
  await expect(page.getByTitle("What happens to traffic").filter({ visible: true })).toContainText("3× spike");

  // A design with work in it isn't replaced without asking.
  await page.goto("/");
  await expect(cards(page)).toHaveCount(8);
  await open.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Replace “URL shortener”?");
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(page).toHaveURL(/\/$/);
  await open.click();
  await dialog.getByRole("button", { name: "Replace it" }).click();
  await expect(page).toHaveURL(/\/design$/);

  // This one is as it came, so the next takes its place at once.
  await page.goto("/");
  await expect(cards(page)).toHaveCount(8);
  await open.click();
  await expect(page).toHaveURL(/\/design$/);
});

test("with an account the running example becomes a project", async ({ page }) => {
  await signUp(page);
  await page.goto("/");
  await expect(cards(page)).toHaveCount(8);
  await page.getByRole("link", { name: "Open this one" }).click();
  await expect(page).toHaveURL(/\/projects\/[\w-]{36}$/);
  await expect(cards(page)).toHaveCount(8);
});
