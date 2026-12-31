import { cards, everywhere, expect, signUp, test } from "./test";

test("a project is saved, shared and kept private", everywhere, async ({ page, browser, browserName, context }) => {
  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  }
  await signUp(page);
  await page.getByRole("button", { name: /New project/ }).first().click();
  await expect(page).toHaveURL(/\/projects\/[\w-]{36}$/);
  await page.getByRole("button", { name: "Templates" }).click();
  await page.getByRole("tab", { name: "Chat app" }).click();
  // The one before it is still there for a moment.
  const template = page.getByRole("tabpanel", { name: "Chat app" });
  await template.getByRole("button", { name: "Use this template" }).click();
  await expect(cards(page)).toHaveCount(8);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(cards(page)).toHaveCount(8);

  await page.getByRole("button", { name: "Share" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create a link and copy it" }).click();
  const link = await dialog.getByLabel("Share link").inputValue();
  await dialog.getByRole("button", { name: /Copy link|Link copied/ }).click();
  await expect(dialog.getByRole("button", { name: "Link copied" })).toBeVisible();

  // Someone else opens the link, but not the project.
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(link);
  await expect(cards(stranger)).toHaveCount(8);
  await expect(stranger.getByText("View only")).toBeVisible();
  await signUp(stranger);
  const answer = await stranger.goto(page.url());
  expect(answer?.status()).toBe(404);
  await expect(stranger.getByText("This project isn’t here")).toBeVisible();
  await stranger.context().close();
});

test("a password never ends up in the address", everywhere, async ({ browser }) => {
  // Like pressing the button before the page's scripts are there.
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of ["/sign-in", "/sign-up"]) {
    await page.goto(path);
    if (path === "/sign-up") await page.getByLabel("Name", { exact: true }).fill("Sam");
    await page.getByLabel("Email", { exact: true }).fill("sam@example.test");
    await page.getByLabel("Password", { exact: true }).fill("a-long-password");
    await page.locator("button[type=submit]").click();
    await expect(page.locator("form")).toBeVisible();
    expect(page.url()).not.toContain("password");
  }
  await context.close();
});

test("typing is not interrupted when the page is ready", everywhere, async ({ page }) => {
  let start = () => {};
  const ready = new Promise<void>((resolve) => (start = resolve));
  await page.route("**/*.js*", async (route) => {
    await ready;
    await route.continue();
  });
  await page.goto("/sign-up", { waitUntil: "commit" });
  const email = page.getByLabel("Email", { exact: true });
  await email.focus();
  start();
  await page.waitForLoadState("networkidle");
  await expect(email).toBeFocused();
});

test("a wrong password is refused in plain words", async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "10.9.8.7" });
  await page.goto("/sign-in");
  const answer = await page.request.post("/api/auth/sign-in/email", {
    data: { email: "nobody@example.test", password: "not-the-password" },
  });
  expect(answer.status()).toBe(401);
});
