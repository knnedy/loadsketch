import { cards, expect, openExample, test } from "./test";

test("a design opens readable, and settings leave what was tapped in view", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  const zoom = () =>
    page.locator(".react-flow__viewport").evaluate((view) => new DOMMatrix(getComputedStyle(view).transform).a);
  await expect.poll(zoom).toBeCloseTo(0.64);
  await cards(page).nth(1).tap();
  const sheet = page.getByRole("complementary", { name: "Settings" });
  await expect(sheet).toBeVisible();
  await expect
    .poll(async () => {
      const [card, top] = [await cards(page).nth(1).boundingBox(), (await sheet.boundingBox())!.y];
      return card!.y > 0 && card!.y + card!.height < top;
    })
    .toBe(true);
  await page.getByRole("button", { name: "Close settings" }).tap();
  await page.getByRole("button", { name: "See all" }).tap();
  await expect.poll(zoom).toBeLessThan(0.4);
  await page.getByRole("button", { name: "Zoom in" }).tap();
  await expect.poll(zoom).toBeCloseTo(0.64);
});
