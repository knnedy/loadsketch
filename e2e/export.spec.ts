import { readFile } from "node:fs/promises";
import { everywhere, expect, openExample, test } from "./test";

const PNG = [0x89, 0x50, 0x4e, 0x47];

test("a design is saved and copied as a picture", everywhere, async ({ page, context, browserName }) => {
  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  }
  await openExample(page, "saas-starter", 6);
  await page.getByRole("button", { name: "Export" }).click();
  const dialog = page.getByRole("dialog");
  const picture = dialog.getByAltText("Preview of the image");
  // WebKit needs a few seconds for a picture, and longer beside another browser.
  await expect
    .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth), { timeout: 25_000 })
    .toBeGreaterThan(300);
  // An empty picture has one colour, so it counts how many there are.
  const colours = await picture.evaluate((image: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [image.naturalWidth, image.naturalHeight];
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 4) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    return seen.size;
  });
  expect(colours).toBeGreaterThan(200);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Download PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("saas-starter.png");
  expect([...(await readFile(await download.path())).subarray(0, 4)]).toEqual(PNG);

  await dialog.getByRole("button", { name: "Copy image" }).click();
  await expect(dialog.getByRole("button", { name: "Copied" })).toBeVisible();
});
