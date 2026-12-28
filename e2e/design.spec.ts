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
  await expect(page.getByRole("region", { name: "Results" })).toContainText("PostgreSQL runs out of room at 1:06");
});
