import { expect, signUp, test } from "./test";

test("search engines find the public pages and only those", async ({ page, request }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Loadsketch: design a system and see where it breaks");
  const head = (selector: string, attribute = "content") =>
    page.locator(`head ${selector}`).first().getAttribute(attribute);
  expect(await head('meta[name="description"]')).toContain("no account needed");
  expect(await head('meta[property="og:title"]')).toContain("see where it breaks");
  expect(await head('meta[name="twitter:card"]')).toBe("summary_large_image");
  const picture = new URL((await head('meta[property="og:image"]'))!);
  expect((await request.get(picture.pathname)).headers()["content-type"]).toBe("image/png");
  expect(await head('link[rel="canonical"]', "href")).toMatch(/^https:\/\/loadsketch\./);

  await page.goto("/design?example=chat-app");
  await expect(page).toHaveTitle("Design a system | Loadsketch");
  expect(await head('link[rel="canonical"]', "href")).toMatch(/\/design$/);

  await page.goto("/numbers");
  await expect(page).toHaveTitle("How the numbers are made | Loadsketch");
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/numbers");

  await page.goto("/privacy");
  await expect(page).toHaveTitle("Privacy | Loadsketch");
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/privacy");

  await page.goto("/sign-in");
  await expect(page).toHaveTitle("Sign in | Loadsketch");
  expect(await head('meta[name="robots"]')).toContain("noindex");
  expect(await (await request.get("/robots.txt")).text()).toContain("sitemap.xml");
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("projects");
});

test("a project has its name in the tab", async ({ page }) => {
  await signUp(page);
  await expect(page).toHaveTitle("Projects | Loadsketch");
  await page.getByRole("button", { name: /New project/ }).first().click();
  await expect(page).toHaveTitle("Untitled project | Loadsketch");
});
