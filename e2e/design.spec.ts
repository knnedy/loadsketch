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

test("traffic is dragged in the run bar, and one undo takes it back", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  const results = page.getByRole("region", { name: "Results" });
  await expect(results).toContainText("Everything keeps up");
  const amount = page.getByRole("slider", { name: "Requests sent" });
  await expect(amount).toHaveAccessibleDescription("It can take 3.7K/s.");
  await expect(amount).toHaveAttribute("aria-valuetext", "2K/s");
  const box = (await amount.boundingBox())!;
  const y = box.y + box.height / 2;
  // The scale goes from 0 to 10K, and the handle is 18 wide.
  const drag = (total: number) =>
    page.mouse.move(box.x + 9 + ((box.width - 18) * total) / 10_000, y, { steps: 6 });
  await drag(2000);
  await page.mouse.down();
  // It catches on the breaking point, and past that it is red.
  await drag(3650);
  await expect(amount).toHaveAttribute("aria-valuetext", "3.7K/s");
  await expect(results).toContainText("Everything keeps up");
  await drag(6000);
  const exact = page.getByRole("button", { name: "Type how much is sent" });
  await expect(exact).toContainText("% fail");
  // Back to the start and out again is still one drag.
  await drag(2050);
  await expect(amount).toHaveAttribute("aria-valuetext", "2K/s");
  await expect(exact).toContainText("sent");
  await drag(6000);
  await page.mouse.up();
  await expect(cards(page).filter({ hasText: "Client" })).toContainText(/6K\/s|5\.9K\/s|6\.1K\/s/);
  await page.keyboard.press("Control+z");
  await expect(cards(page).filter({ hasText: "Client" })).toContainText("2K/s");
  await expect(amount).toHaveAttribute("aria-valuetext", "2K/s");

  await amount.press("ArrowRight");
  await expect(amount).toHaveAttribute("aria-valuetext", "2.2K/s");
  await page.getByRole("button", { name: "Type how much is sent" }).click();
  await page.getByRole("textbox", { name: "Requests sent a second" }).fill("7500");
  await page.keyboard.press("Enter");
  await expect(amount).toHaveAttribute("aria-valuetext", "7.5K/s");

  // More room for the database moves the breaking point.
  await page.getByRole("button", { name: "Find the right size" }).click();
  await expect(amount).not.toHaveAccessibleDescription("It can take 3.7K/s.");
});
