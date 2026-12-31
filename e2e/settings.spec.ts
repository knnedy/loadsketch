import type { Page } from "@playwright/test";
import { expect, signUp, test } from "./test";

const FIRST = "a-long-password";
const SECOND = "another-long-one";

async function open(page: Page) {
  const email = await signUp(page);
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Account settings" }).click();
  await expect(page.getByRole("heading", { name: "Signing in" })).toBeVisible();
  return email;
}

async function changeEmail(page: Page, to: string, password: string) {
  await page.getByRole("button", { name: "Change your email" }).click();
  await page.getByLabel("New email").fill(to);
  await page.getByLabel("Your password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Save email" }).click();
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/sign-in?redirect=%2Fsettings");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("a name, an email address and a password can be changed", async ({ page, browser }) => {
  const email = await open(page);
  await page.getByRole("button", { name: "Change your name" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sam Changed");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sam Changed" })).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await other.setExtraHTTPHeaders({ "x-forwarded-for": `10.8.${Math.floor(Math.random() * 254) + 1}.3` });
  await signIn(other, email, FIRST);
  await expect(other).toHaveURL(/\/settings$/);

  await page.getByRole("button", { name: "Change your password" }).click();
  await page.getByLabel("Current password").fill(FIRST);
  await page.getByLabel("New password").fill(SECOND);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed")).toBeVisible();
  await other.reload();
  await expect(other).toHaveURL(/\/sign-in/);

  const next = `new-${email}`;
  await changeEmail(page, next, FIRST);
  await expect(page.getByText("That isn’t your password")).toBeVisible();
  await page.getByLabel("Your password", { exact: true }).fill(SECOND);
  await page.getByRole("button", { name: "Save email" }).click();
  await expect(page.getByText(`We sent a link to ${next}`)).toBeVisible();
  await signIn(other, next, SECOND);
  await expect(other).toHaveURL(/\/settings$/);
  await other.context().close();
});

test("an email address of someone else is refused", async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  const taken = await signUp(other);
  await other.context().close();
  const email = await open(page);
  await changeEmail(page, taken, FIRST);
  await expect(page.getByText("already has another account")).toBeVisible();
  await page.reload();
  await expect(page.getByText(email).first()).toBeVisible();
});

test("an account is only deleted with its password, and its links stop working", async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole("button", { name: /New project/ }).first().click();
  await expect(page).toHaveURL(/\/projects\/[\w-]{36}$/);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "Create a link and copy it" }).click();
  const link = await page.getByLabel("Share link").inputValue();
  await page.goto("/settings");

  // Not even past the page, with the session alone.
  for (const [path, body] of [["delete-user", {}], ["delete-user", { password: "wrong-password" }], ["change-email", { newEmail: "thief@example.test" }]] as const) {
    const answer = await page.request.post(`/api/auth/${path}`, { data: body, headers: { origin: new URL(page.url()).origin } });
    expect(await answer.json(), path).toMatchObject({ code: "INVALID_PASSWORD" });
  }

  await page.getByRole("button", { name: "Delete my account" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("its 1 project are erased");
  await dialog.getByLabel("Your password", { exact: true }).fill(FIRST);
  await dialog.getByRole("button", { name: "Delete it" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  expect((await page.goto(link))?.status()).toBe(404);
  await signIn(page, email, FIRST);
  await expect(page.getByText("That email and password don’t go together")).toBeVisible();
});

test("the settings need an account", async ({ page }) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fsettings$/);
});
