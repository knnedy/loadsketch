import type { Locator, Page } from "@playwright/test";
import { cards, expect, openExample, test } from "./test";

// Small screens have a button of their own for it.
const shape = (page: Page) => page.getByTitle("What happens to traffic").filter({ visible: true });

// About a second, but several browsers at once share the processor.
const WORKING_OUT = { timeout: 30_000 };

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
  await shape(page).click();
  await page.getByText("Spike", { exact: true }).click();
  const results = page.getByRole("region", { name: "Results" });
  // It isn't given away before the run gets there.
  await expect(results).toContainText("All fine so far");
  await expect(results).toContainText("PostgreSQL runs out of room at 1:06", { timeout: 15_000 });
  await expect(cards(page).filter({ hasText: "PostgreSQL" })).toContainText("Losing 180/s");
  await expect(cards(page).filter({ hasText: "Client" })).toContainText("3% fail");

  await page.getByRole("button", { name: "Ways to fix it" }).click();
  // Most of what gets there writes, so only one of the three is a way out.
  const ways = page.getByRole("dialog");
  await expect(ways).toContainText("Only one of these is enough for PostgreSQL", WORKING_OUT);
  await expect(ways).toContainText("63% of what it gets writes");
  await expect(ways.getByRole("button")).toHaveCount(1);
  await ways.getByRole("button", { name: /^A bigger machine/ }).click();
  await expect(results).toContainText("Everything keeps up");
  await expect(page.getByText("300/s, now 650/s")).toBeVisible();
});

test("a cache can be put in front of a full database, and taken away again", async ({ page }) => {
  await openExample(page, "saas-starter", 6);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shape(page).click();
  await page.getByText("Spike", { exact: true }).click();
  const results = page.getByRole("region", { name: "Results" });
  await expect(results).toContainText("Supabase runs out of room", { timeout: 15_000 });
  await results.getByRole("button", { name: "Ways to fix it" }).click();
  await expect(page.getByRole("dialog")).toContainText("Any of these is enough for Supabase", WORKING_OUT);
  await page.getByRole("button", { name: /^A cache in front of it/ }).click();
  await expect(cards(page)).toHaveCount(7);
  await expect(results).toContainText("Everything keeps up");
  await expect(page.getByText("New, answers 80%")).toBeVisible();
  await results.getByRole("button", { name: "Undo" }).click();
  await expect(cards(page)).toHaveCount(6);
  await expect(results).toContainText("Supabase runs out of room");
});

test("a design that no traffic gets into says so, and one button fixes it", async ({ page }) => {
  await page.goto("/design");
  const results = page.getByRole("region", { name: "Results" });
  const library = page.getByRole("complementary", { name: "Add a component" });
  const add = async (name: string) => {
    await library.getByRole("combobox", { name: "Search components" }).fill(name);
    await library.getByText(name, { exact: true }).first().click();
  };
  const run = page.getByRole("button", { name: "Run", exact: true });
  await page.getByRole("button", { name: /^Add component/ }).click();
  await add("API server");
  await run.click();
  await expect(results).toContainText("This can't run yet");
  await results.getByRole("button", { name: "Add a Client" }).click();
  await expect(cards(page)).toHaveCount(2);
  await expect(results).toContainText("Every request was answered.");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(cards(page)).toHaveCount(1);
  await expect(page.locator(".react-flow__edge")).toHaveCount(0);
  await expect(results).toContainText("This can't run yet");
});

test("components follow each other, and undo takes back the link first", async ({ page }) => {
  await page.goto("/design");
  const library = page.getByRole("complementary", { name: "Add a component" });
  const links = page.locator(".react-flow__edge");
  for (const name of ["Client", "API server", "PostgreSQL"]) {
    await page.getByRole("button", { name: /^Add component/ }).click();
    await library.getByRole("combobox", { name: "Search components" }).fill(name);
    await library.getByText(name, { exact: true }).first().click();
    await expect(library).toBeHidden();
    // Somewhere empty, so nothing is selected.
    await page.mouse.click(640, 560);
  }
  await expect(links).toHaveCount(2);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(links).toHaveCount(1);
  await expect(cards(page)).toHaveCount(3);
});

test("more room for a full database is a choice", async ({ page }) => {
  await openExample(page, "saas-starter", 6);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  const results = page.getByRole("region", { name: "Results" });
  await results.getByRole("button", { name: "Find its limit" }).click();
  await expect(results).toContainText("Handles up to 600 requests a second", WORKING_OUT);
  await results.getByRole("button", { name: "Make room for more" }).click();
  await expect(page.getByRole("dialog")).toContainText("is enough for 923 requests a second", WORKING_OUT);
  await page.getByRole("button", { name: /^A cache in front of it/ }).click();
  await expect(cards(page)).toHaveCount(7);
  await expect(results).toContainText("Handles up to 1K requests a second", WORKING_OUT);
});

test("a slow service nobody has to wait for is left out of the wait", async ({ page }) => {
  await openExample(page, "mpesa-checkout", 10);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Open the results" }).click();
  const results = page.getByRole("region", { name: "Results" });
  await results.getByRole("tab", { name: "Speed with a suggestion" }).click(WORKING_OUT);
  await expect(results).toContainText("M-Pesa (Daraja) takes the longest");
  await results.getByRole("button", { name: "Don’t wait for M-Pesa (Daraja)" }).click();
  await expect(results).toContainText("The slowest 1% now takes 119ms, was 4.7s", WORKING_OUT);
  await expect(results.getByRole("tab", { name: "Speed", exact: true })).toBeVisible();
  await results.getByRole("button", { name: "Undo" }).click();
  await expect(results.getByRole("tab", { name: "Speed with a suggestion" })).toBeVisible(WORKING_OUT);
});

test("the results say how the numbers are made", async ({ page, context }) => {
  await openExample(page, "three-tier-web-app", 7);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Open the results" }).click();
  const results = page.getByRole("region", { name: "Results" });
  // One view at a time, under the same answer.
  await results.getByRole("tab", { name: "Speed" }).click();
  await expect(results).toContainText("99% within");
  await results.getByRole("tab", { name: "What happened" }).click();
  await expect(results).toContainText("Nothing broke or came close");
  await results.getByRole("tab", { name: "Result", exact: true }).click();
  await results.getByRole("button", { name: "How this is worked out" }).click();
  const opened = context.waitForEvent("page");
  await results.getByRole("link", { name: "How the numbers are made" }).click();
  const numbers = await opened;
  // The run goes on where it was.
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  const same = numbers.getByRole("region", { name: "The same run, worked out both ways" });
  await expect(same).toContainText("3× the traffic");
  await same.getByText("The cache fails").click();
  await expect(same).toContainText("The cache is down");
  await expect(same.getByRole("listitem")).toHaveCount(4);
  await numbers.getByRole("button", { name: /^Show all/ }).click();
  await expect(numbers.getByRole("link", { name: /^Slack/ })).toHaveAttribute("href", /^https:/);
});

test("a result that looks wrong is reported on GitHub, with the design only when chosen", async ({ page }) => {
  await openExample(page, "saas-starter", 6);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Open the results" }).click();
  await page.getByRole("button", { name: "This looks wrong" }).click();
  await expect(page.getByRole("button", { name: "Continue on GitHub" })).toBeDisabled();
  await page.getByRole("textbox", { name: /What looks wrong/ }).fill("Too calm");
  const go = page.getByRole("link", { name: "Continue on GitHub" });
  const body = async () => new URL((await go.getAttribute("href"))!).searchParams.get("body")!;
  expect(await body()).toBe("Too calm");
  await page.getByRole("switch", { name: "Attach this design" }).click();
  await expect.poll(body).toContain("Everything keeps up");
  // The link in it opens the same design.
  await page.goto((await body()).match(/\((http[^)]+)\)/)![1]);
  await expect(cards(page)).toHaveCount(6);
});

test("a load balancer leaves out a server that is down", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await cards(page).filter({ hasText: "API server 1" }).click();
  await page.getByRole("button", { name: "Take it down" }).click();
  await expect(cards(page).filter({ hasText: "Client" })).toContainText("20% fail");
  const parts = page.locator(".react-flow__edgelabel-renderer");
  await expect(parts.getByText("100%", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(parts.getByText("0%", { exact: true })).toBeVisible();
  await expect(cards(page).filter({ hasText: "Client" })).not.toContainText("fail");

  await page.getByRole("button", { name: "Open the results" }).click();
  await expect(page.getByRole("region", { name: "Results" })).toContainText(
    "Load balancer noticed after 7.5 seconds and sent the rest to API server 2.",
  );
});

test("a cache that goes down sends everything to the database, and comes back empty", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await cards(page).filter({ hasText: "Redis" }).click();
  await expect(page.getByText("PostgreSQL gets all of its requests.")).toBeVisible();
  await page.getByRole("button", { name: "Take it down" }).click();
  await expect(page.getByText("PostgreSQL gets everything now")).toBeVisible();
  await expect(page.getByRole("region", { name: "Results" })).toContainText(
    "Redis is down, so its requests come here too.",
  );
  await expect(page.getByText(/^Filling up again\. Answers \d+%$/)).toBeVisible({ timeout: 25_000 });

  await page.getByRole("switch", { name: "Go on without it when it's down" }).click();
  await expect(page.getByText("Its requests fail.", { exact: true })).toBeVisible();
});

test("one copy can go down while the others go on", async ({ page }) => {
  await openExample(page, "url-shortener", 8);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await cards(page).filter({ hasText: "Redirect API" }).click();
  // It is noticed within a second, so the run waits.
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Lose one copy" }).click();
  await expect(page.getByText("1 of 3 copies down. Nobody has noticed yet")).toBeVisible();
  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.getByText("1 of 3 copies down. The other 2 take over")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("region", { name: "Results" })).toContainText("Redirect API loses a copy");
});

test("something can be slowed down from its card, and the results name it", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await cards(page).filter({ hasText: "PostgreSQL" }).click();
  await page.getByRole("button", { name: "Break it", exact: true }).click();
  const list = page.getByRole("dialog");
  await expect(list.getByRole("button")).toHaveText([/^Slow it down/, /^Take it down/]);
  await list.getByRole("button", { name: /^Slow it down/ }).click();
  await expect(page.getByText("5 times slower, 25ms each")).toBeVisible();
  const results = page.getByRole("region", { name: "Results" });
  await expect(results).toContainText("You made it 5 times slower.");
  await page.getByRole("textbox", { name: "Times slower" }).fill("2");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Each request takes 10ms instead of 5.0ms.")).toBeVisible();

  // The same is in its menu, with the way back.
  await cards(page).filter({ hasText: "PostgreSQL" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Back to full speed" }).click();
  await expect(results).toContainText("Everything keeps up");
  await cards(page).filter({ hasText: "Redis" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Break it for a minute" }).click();
  await page.getByRole("menuitem", { name: "Take it down" }).click();
  await expect(page.getByText("PostgreSQL gets everything now")).toBeVisible();
});

test("copies of a database only share the reading", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  await cards(page).filter({ hasText: "PostgreSQL" }).click();
  await page.getByRole("button", { name: "Copies, one more" }).click();
  await expect(page.getByText(/Every copy has to do each write, and that is \d+% of its requests/)).toBeVisible();
  await page.getByRole("button", { name: "Change that" }).click();
  await expect(page.getByText("Only reading", { exact: true })).toBeVisible();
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
  const bar = page.getByRole("region", { name: "Run", exact: true });
  await expect(bar).toContainText("% fail");
  // Back to the start and out again is still one drag.
  await drag(2050);
  await expect(amount).toHaveAttribute("aria-valuetext", "2K/s");
  await expect(bar).not.toContainText("fail");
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

  // The longest texts still fit, also in the narrowest window with a slider.
  await shape(page).click();
  await page.getByText("Ramp", { exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(shape(page)).toContainText("ramp");
  await page.getByRole("button", { name: "Open the results" }).click();
  await expect(bar.getByText("% fail")).toBeVisible();
  const right = async (part: Locator) => {
    const { x, width } = (await part.boundingBox())!;
    return x + width;
  };
  for (const width of [768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const half = (await bar.getByText("Traffic", { exact: true }).boundingBox())!;
    expect(await right(shape(page))).toBeLessThan(half.x);
    expect(await right(bar.getByText("% fail"))).toBeLessThan(await right(bar));
  }

  // More room for the database moves the breaking point.
  await page.getByRole("button", { name: "Ways to fix it" }).click();
  await page.getByRole("button", { name: /^A bigger machine/ }).click(WORKING_OUT);
  await expect(amount).not.toHaveAccessibleDescription("It can take 3.7K/s.");
});

test("says when messages pile up although nothing is lost, and sizes the worker for them", async ({ page }) => {
  await openExample(page, "chat-app", 8);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await shape(page).click();
  await page.getByText("Ramp", { exact: true }).click();
  await page.keyboard.press("Escape");
  const results = page.getByRole("region", { name: "Results" });
  await expect(results).toContainText("Kafka falls behind", { timeout: 15_000 });
  await expect(page.getByRole("slider", { name: "Requests sent" })).toHaveAccessibleDescription("It can take 2.3K/s.", { timeout: 15_000 });
  await results.getByRole("button", { name: "Find the right size" }).click();
  await expect(results).not.toContainText("falls behind", { timeout: 15_000 });
});

test("a template suggests one thing at a time, until there is nothing left", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  const suggestion = page.getByRole("region", { name: "Something to try" });
  await expect(suggestion).toBeHidden();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await suggestion.getByRole("button", { name: "Send a 3× spike" }).click();
  await expect(shape(page)).toContainText("3× spike");
  await expect(suggestion.getByText("Done:")).toBeAttached({ timeout: 15_000 });

  await suggestion.getByRole("button", { name: "Take API server 1 down" }).click({ timeout: 10_000 });
  await expect(shape(page)).toContainText(/steady/i);
  await expect(page.getByRole("region", { name: "Results" })).toContainText("API server 1");
  await suggestion.getByRole("button", { name: "Let Redis answer only 40%" }).click({ timeout: 20_000 });
  await expect(suggestion).toBeHidden({ timeout: 20_000 });
  // What was done stays done, also after coming back.
  await expect(page.getByText("Saved in this browser")).toBeVisible();
  await page.goto("/design");
  await expect(cards(page)).toHaveCount(7);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByRole("region", { name: "Results" })).toContainText("PostgreSQL");
  await expect(suggestion).toBeHidden();
});

test("a template replaces the design or goes beside it, and a run tests one of them", async ({ page }) => {
  await openExample(page, "saas-starter", 6);
  const use = async (button: string) => {
    await page.getByRole("button", { name: "Templates" }).click();
    await page.getByRole("tab", { name: /^Three-tier web app/ }).click();
    await page.getByRole("button", { name: button }).click();
  };
  await use("Replace my design");
  await expect(cards(page)).toHaveCount(7);
  await page.keyboard.press("Control+z");
  await expect(cards(page)).toHaveCount(6);

  await use("Add beside it");
  await expect(cards(page)).toHaveCount(13);
  const choice = page.getByRole("group", { name: "What to test" });
  await expect(choice).toHaveCount(0);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(choice.getByRole("button", { name: "Three-tier web app" })).toHaveAttribute("aria-pressed", "true");
  const left = page.locator(".react-flow__node-component [data-aside]");
  // The run is close to the tested one, and cards off screen aren't drawn.
  await expect(async () => {
    await page.getByRole("button", { name: "Zoom out" }).click();
    await expect(left).toHaveCount(6, { timeout: 500 });
  }).toPass();
  await left.filter({ hasText: "Supabase" }).click();
  await expect(choice.getByRole("button", { name: "SaaS starter" })).toHaveAttribute("aria-pressed", "true");

  await choice.getByRole("button", { name: "Both together" }).click();
  await expect(left).toHaveCount(0);
  await expect(page.getByText("Their requests are added up.")).toBeVisible();
});

test("cards are copied to another design with their links, and cut out of the first", async ({ page, browser }) => {
  await openExample(page, "three-tier-web-app", 7);
  await cards(page).filter({ hasText: "Redis" }).click();
  await cards(page).filter({ hasText: "API server 1" }).click({ modifiers: ["ControlOrMeta"] });
  await page.keyboard.press("ControlOrMeta+x");
  await expect(cards(page)).toHaveCount(5);

  // Someone else's browser has no design to replace, but the same clipboard.
  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await other.goto("/design");
  await expect(other.getByText("What are you designing?")).toBeVisible();
  await other.keyboard.press("ControlOrMeta+v");
  await expect(cards(other)).toHaveCount(2);
  await expect(other.locator(".react-flow__edge")).toHaveCount(1);
  await other.keyboard.press("ControlOrMeta+v");
  await expect(cards(other)).toHaveCount(4);
  await elsewhere.close();

  await page.keyboard.press("ControlOrMeta+z");
  await expect(cards(page)).toHaveCount(7);

  // Words from somewhere else change nothing, and it says why.
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/plain", "Just some words");
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true }));
  });
  await expect(page.getByRole("alert").filter({ hasText: "isn't from a design" })).toBeVisible();
  await expect(cards(page)).toHaveCount(7);
});

test("Alt pulls out a copy, and one undo takes it back", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  await page.waitForTimeout(600);
  const card = cards(page).filter({ hasText: "API server 2" });
  const original = page.locator(`[data-id="${await card.getAttribute("data-id")}"]`);
  const before = (await card.boundingBox())!;
  const x = before.x + before.width / 2;
  const y = before.y + 20;
  await page.mouse.move(x, y);
  await page.keyboard.down("Alt");
  await page.mouse.down();
  await page.mouse.move(x, y + 160, { steps: 6 });
  await expect(card).toHaveCount(2);
  // Letting go of Alt moves the card itself after all.
  await page.keyboard.up("Alt");
  await page.mouse.move(x, y + 164);
  await expect(card).toHaveCount(1);
  await page.keyboard.down("Alt");
  await page.mouse.move(x, y + 160);
  await page.mouse.up();
  await page.keyboard.up("Alt");
  await expect(card).toHaveCount(2);
  expect((await original.boundingBox())!.y).toBeCloseTo(before.y, 0);
  await expect(page.locator(".react-flow__edge")).toHaveCount(7);
  await expect(page.getByRole("complementary", { name: "Settings" })).toBeHidden();

  await page.keyboard.press("ControlOrMeta+z");
  await expect(card).toHaveCount(1);
});

test("several cards are lined up from the bar above them, and looked at closely", async ({ page }) => {
  await openExample(page, "three-tier-web-app", 7);
  const one = cards(page).filter({ hasText: "API server 1" });
  const two = cards(page).filter({ hasText: "API server 2" });
  await one.click();
  await two.click({ modifiers: ["ControlOrMeta"] });
  await page.getByRole("button", { name: "Arrange" }).click();
  // Two cards have nothing to even out.
  await expect(page.getByRole("button", { name: /Space evenly/ })).toBeHidden();
  await page.getByRole("button", { name: "Line up in a row" }).click();
  await expect(async () => {
    const [a, b] = [(await one.boundingBox())!, (await two.boundingBox())!];
    expect(b.y).toBeCloseTo(a.y, 0);
    expect(b.x).toBeGreaterThan(a.x + a.width);
    // The next group makes room.
    const redis = (await cards(page).filter({ hasText: "Redis" }).boundingBox())!;
    expect(redis.x).toBeGreaterThan(b.x + b.width);
  }).toPass();

  const width = async () => (await one.boundingBox())!.width;
  const before = await width();
  await page.keyboard.press("Shift+Digit2");
  await expect.poll(width).toBeGreaterThan(before * 1.1);
  await page.keyboard.press("Shift+Digit1");
  await expect.poll(width).toBeLessThan(before * 1.1);
});
