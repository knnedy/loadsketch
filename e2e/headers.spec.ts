import { everywhere, expect, test } from "./test";

for (const path of ["/", "/design", "/sign-in"]) {
  test(`${path} is sent with the security headers`, everywhere, async ({ page }) => {
    const answer = await page.goto(path);
    const headers = answer!.headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).not.toContain("unsafe-eval");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-powered-by"]).toBeUndefined();
    await expect(page.locator("h1, h2").first()).toBeVisible();
  });
}
