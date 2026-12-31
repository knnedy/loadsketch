import type { Page } from "@playwright/test";
import { expect, signUp, test } from "./test";

const NEW = "a-different-password";

// The link in the newest email with this subject.
async function linkIn(page: Page, to: string, subject: string) {
  let link = "";
  await expect(async () => {
    const got: { subject: string; text: string }[] = await (
      await page.request.get(`http://localhost:3114/?to=${encodeURIComponent(to)}`)
    ).json();
    const email = got.findLast((each) => each.subject === subject);
    link = /https?:\/\/\S+/.exec(email?.text ?? "")?.[0] ?? "";
    expect(link).not.toBe("");
  }).toPass({ timeout: 10_000 });
  return link;
}

const emailRow = (page: Page) => page.getByRole("heading", { name: "Email" }).locator("xpath=ancestor::div[3]");

test("a forgotten password is replaced through an email, once", async ({ page }) => {
  const email = await signUp(page);
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  // The page before it has an Email field too.
  await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("heading", { name: "Look in your email" })).toBeVisible();

  const link = await linkIn(page, email, "Choose a new password");
  await page.goto(link);
  await page.getByLabel("New password").fill(NEW);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Your password is changed")).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(NEW);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.goto(link);
  await expect(page.getByRole("heading", { name: "This link doesn’t work any more" })).toBeVisible();
});

test("an unknown address gets the same answer as a known one", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("nobody@example.test");
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("heading", { name: "Look in your email" })).toBeVisible();
  const got = await page.request.get("http://localhost:3114/?to=nobody%40example.test");
  expect(await got.json()).toEqual([]);
});

test("an address is confirmed, and then only changes after a second email", async ({ page }) => {
  const email = await signUp(page);
  await page.goto("/settings");
  await expect(page.getByText("Not confirmed yet")).toBeVisible();
  await page.goto(await linkIn(page, email, "Confirm your email"));
  await expect(page).toHaveURL(/\/settings$/);
  await expect(emailRow(page).getByText("Confirmed", { exact: true })).toBeVisible();

  const next = `next-${email}`;
  await page.getByRole("button", { name: "Change your email" }).click();
  await page.getByLabel("New email").fill(next);
  await page.getByLabel("Your password", { exact: true }).fill("a-long-password");
  await page.getByRole("button", { name: "Save email" }).click();
  await expect(page.getByText("Until then you sign in with the old address")).toBeVisible();
  await page.reload();
  await expect(emailRow(page)).toContainText(email);
  await expect(emailRow(page)).not.toContainText(next);
  await page.goto(await linkIn(page, next, "Confirm your email"));
  await expect(emailRow(page)).toContainText(next);
});

test("Google is asked for the right things, and says no in plain words", async ({ page }) => {
  let asked: URL | null = null;
  await page.route("https://accounts.google.com/**", (route) => {
    asked = new URL(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "<h1>Google</h1>" });
  });
  await page.goto("/sign-in?redirect=%2Fsettings");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("heading", { name: "Google" })).toBeVisible();
  expect(asked!.searchParams.get("client_id")).toBe("for-tests");
  expect(asked!.searchParams.get("redirect_uri")).toMatch(/\/api\/auth\/callback\/google$/);

  // Someone closed the window there.
  const state = asked!.searchParams.get("state");
  await page.goto(`/api/auth/callback/google?error=access_denied&state=${state}`);
  await expect(page.getByText("You closed the Google window")).toBeVisible();
  await page.goto("/sign-in?error=account_not_linked");
  await expect(page.getByText("already has an account with a password")).toBeVisible();
});
