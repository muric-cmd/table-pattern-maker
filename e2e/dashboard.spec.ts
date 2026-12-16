import { expect, test, type Locator, type Page } from "@playwright/test";
import { forgetSession, loginAs } from "./helpers/login";
import { createPatternAs, deleteAllPatterns } from "./helpers/patterns";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const BLANK_ERROR = "Please type a name.";

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await deleteAllPatterns("A");
  await loginAs(page, "A");
});

function newPatternButton(page: Page): Locator {
  return page.getByRole("button", { name: "New pattern" });
}

function card(page: Page, title: string): Locator {
  return page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title }) });
}

async function expectTall(locator: Locator): Promise<void> {
  const box = await locator.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
}

test("empty state shows the hint and the sticky New pattern button", async ({ page }) => {
  await page.goto("/patterns");
  await expect(page.getByRole("heading", { name: "No venues yet" })).toBeVisible();
  await expect(page.getByText("Tap New pattern to draw your first venue.")).toBeVisible();
  await expect(newPatternButton(page)).toBeInViewport({ ratio: 1 });
  await expectTall(newPatternButton(page));
  await expectTall(page.getByRole("button", { name: "Sign out" }));
});

test("create opens the new pattern, and back shows its card", async ({ page }) => {
  await page.goto("/patterns");
  await newPatternButton(page).click();
  const dialog = page.getByRole("dialog", { name: "Name your venue" });
  const input = dialog.getByRole("textbox", { name: "Name" });
  await expect(input).toHaveValue("My venue");
  await input.fill("Garden party");
  await dialog.getByRole("button", { name: "Create" }).click();

  await expect(page).toHaveURL(new RegExp(`/patterns/${UUID}$`));
  await expect(page.getByRole("heading", { name: "Garden party" })).toBeVisible();

  await page.goBack();
  const created = card(page, "Garden party");
  await expect(created).toBeVisible();
  await expect(created.getByText("Edited just now")).toBeVisible();
});

test("create with a blank name shows an inline error and creates nothing", async ({ page }) => {
  await page.goto("/patterns");
  await newPatternButton(page).click();
  const dialog = page.getByRole("dialog", { name: "Name your venue" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("   ");
  await dialog.getByRole("button", { name: "Create" }).click();

  await expect(dialog.getByText(BLANK_ERROR)).toBeVisible();
  await expect(page).toHaveURL(/\/patterns$/);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "No venues yet" })).toBeVisible();
});

test("rename updates the card; a blank name is refused", async ({ page }) => {
  await createPatternAs("A", "Old name");
  await page.goto("/patterns");

  await card(page, "Old name").getByRole("button", { name: "Rename" }).click();
  let dialog = page.getByRole("dialog", { name: "Rename venue" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText(BLANK_ERROR)).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(card(page, "Old name")).toBeVisible();

  await card(page, "Old name").getByRole("button", { name: "Rename" }).click();
  dialog = page.getByRole("dialog", { name: "Rename venue" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("Birthday");
  await dialog.getByRole("button", { name: "Save" }).click();

  await expect(card(page, "Birthday")).toBeVisible();
  await expect(page.getByText("Venue renamed")).toBeVisible();
  await expect(card(page, "Old name")).toHaveCount(0);
});

test("delete asks first; Cancel keeps the card, Delete removes it", async ({ page }) => {
  await createPatternAs("A", "Doomed venue");
  await page.goto("/patterns");

  await card(page, "Doomed venue").getByRole("button", { name: "Delete" }).click();
  let dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Delete “Doomed venue”? This can't be undone.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(card(page, "Doomed venue")).toBeVisible();

  await card(page, "Doomed venue").getByRole("button", { name: "Delete" }).click();
  dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Delete" }).click();

  await expect(card(page, "Doomed venue")).toHaveCount(0);
  await expect(page.getByText("Venue deleted")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No venues yet" })).toBeVisible();
});

test("the last card stays above the sticky bar and nothing overflows", async ({ page }) => {
  for (let i = 1; i <= 7; i++) await createPatternAs("A", `Venue ${i}`);
  await page.goto("/patterns");
  await expect(page.getByRole("listitem")).toHaveCount(7);

  const first = page.getByRole("listitem").first();
  await expectTall(first.getByRole("button", { name: "Rename" }));
  await expectTall(first.getByRole("button", { name: "Delete" }));

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = await page.getByRole("listitem").last().boundingBox();
  const bar = await page.locator("[data-slot=new-pattern-bar]").boundingBox();
  expect(last && bar).toBeTruthy();
  expect(last!.y + last!.height).toBeLessThanOrEqual(bar!.y);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
});

test("user B never sees user A's pattern", async ({ page }) => {
  const title = `Only for A ${Date.now()}`;
  const id = await createPatternAs("A", title);

  await loginAs(page, "B");
  await page.goto("/patterns");
  await expect(page.getByRole("heading", { name: "Your venues" })).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);

  await page.goto(`/patterns/${id}`);
  await expect(page.getByText("This venue doesn't exist or isn't yours.")).toBeVisible();
});

test("a malformed pattern id shows the 404 page", async ({ page }) => {
  await page.goto("/patterns/not-a-uuid");
  await expect(page.getByText("This venue doesn't exist or isn't yours.")).toBeVisible();
});

// Keep last: signing out revokes user A's session everywhere.
test("Sign out in the header returns to /", async ({ page }) => {
  await page.goto("/patterns");
  await page.getByRole("button", { name: "Sign out" }).click();
  forgetSession("A");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});
