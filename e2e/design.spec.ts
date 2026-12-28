import { cards, expect, openExample, test } from "./test";

test("a design is built and kept without an account", async ({ page }) => {
  await page.goto("/design");
  await expect(page.getByText("What are you designing?")).toBeVisible();
  const library = page.getByRole("complementary", { name: "Add a component" });
  for (const [index, name] of ["Client", "API server", "PostgreSQL"].entries()) {
    await page.getByRole("button", { name: /^Add component/ }).click();
    await library.getByRole("combobox", { name: "Search components" }).fill(name);
    await library.getByText(name, { exact: true }).first().click();
    await expect(cards(page)).toHaveCount(index + 1);
  }
  await expect(page.locator(".react-flow__edge")).toHaveCount(2);
  await expect(page.getByText("Saved in this browser")).toBeVisible();

  await page.reload();
  await expect(cards(page)).toHaveCount(3);
});

test("a spike shows what breaks first", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByRole("region", { name: "Results" })).toContainText("Everything keeps up");
  await page.getByTitle("What happens to traffic").click();
  await page.getByText("Spike", { exact: true }).click();
  const results = page.getByRole("region", { name: "Results" });
  // It isn't given away before the run gets there.
  await expect(results).toContainText("All fine so far");
  await expect(results).toContainText("PostgreSQL runs out of room at 1:06", { timeout: 15_000 });
  await expect(cards(page).filter({ hasText: "PostgreSQL" })).toContainText("Losing 180/s");
  await expect(cards(page).filter({ hasText: "Client" })).toContainText("3% fail");

  await page.getByRole("button", { name: "Find the right size" }).click();
  await expect(results).toContainText("Everything keeps up");
  await expect(page.getByText("300/s, now 650/s")).toBeVisible();
});

test("a run leaves the design where it is, and the results open on request", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  const view = () => page.locator(".react-flow__viewport").evaluate((el) => getComputedStyle(el).transform);
  // Opening a design moves the view into place first.
  await page.waitForTimeout(600);
  const before = await view();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  const results = page.getByRole("region", { name: "Results" });
  await expect(results).toContainText("Everything keeps up");
  await page.waitForTimeout(600);
  expect(await view()).toBe(before);

  await page.getByRole("button", { name: "Open the results" }).click();
  await expect(results.getByText("slowest 1%")).toBeVisible();
  // Settings on the other side leave room for one of the two.
  await cards(page).filter({ hasText: "PostgreSQL" }).click();
  await expect(page.getByRole("complementary", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open the results" })).toBeVisible();
  await page.getByRole("button", { name: "Close settings" }).click();
  await expect.poll(view).toBe(before);
});

test("cards say less, but larger, from further away", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  const card = cards(page).filter({ hasText: "PostgreSQL" });
  await expect(card).toContainText("Up to 300/s");
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(card).toContainText("300/sat most");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(card).toContainText("53%busy");
});
