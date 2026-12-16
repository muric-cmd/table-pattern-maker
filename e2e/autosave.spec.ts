import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { readPdfPages } from "../lib/export/readback.test-utils";
import { centre, isTouch, mustRect, readDoc, tapAt, waitForStage, type Doc, type Point } from "./helpers/canvas";
import { loginAs, sessionFor } from "./helpers/login";
import { createPatternAs } from "./helpers/patterns";

const FAILED = "Couldn't save your changes. Check your connection and tap Retry.";
const SIGNED_OUT = "You were signed out. Sign in again in a new tab, then tap Retry.";
const NOT_FOUND = "This venue doesn't exist or isn't yours.";
const LOAD_ERROR = "This venue couldn't be opened. Please reload the page.";

type Guest = { name: string; note?: string };
type TableDoc = { id: string; kind: string; guests?: Guest[] };

const created: string[] = [];

// The dev server compiles routes on first use, so steps here can be slower than the defaults allow.
test.describe.configure({ timeout: 90_000 });

test.afterEach(async () => {
  const { client } = await sessionFor("A");
  for (const id of created.splice(0)) {
    await client.from("patterns").delete().eq("id", id);
  }
});

async function newPattern(title = "Autosave venue"): Promise<string> {
  const id = await createPatternAs("A", title);
  created.push(id);
  return id;
}

async function openPattern(page: Page, id: string): Promise<void> {
  await page.goto(`/patterns/${id}`);
  await waitForStage(page);
  await expect(saveStatus(page)).toHaveText("Saved");
}

function header(page: Page): Locator {
  return page.getByRole("banner");
}

function saveStatus(page: Page): Locator {
  return header(page).getByRole("status");
}

function bar(page: Page, name: string): Locator {
  return page.getByRole("button", { name, exact: true });
}

function sheet(page: Page): Locator {
  return page.getByRole("dialog");
}

async function storedDoc(id: string): Promise<unknown> {
  const { client } = await sessionFor("A");
  const { data, error } = await client.from("patterns").select("doc").eq("id", id).single();
  if (error) throw new Error(error.message);
  return (data as { doc: unknown }).doc;
}

/** Waits for the "Saving…" → "Saved" cycle that follows an edit. */
async function expectSaved(page: Page): Promise<void> {
  await expect(saveStatus(page)).toHaveText("Saving…");
  await expect(saveStatus(page)).toHaveText("Saved", { timeout: 15_000 });
}

/** Adds a round table (left selected) and returns its id. */
async function addRound(page: Page): Promise<string> {
  const before = (await readDoc(page)).objects.length;
  await bar(page, "Round table").click();
  await expect.poll(async () => (await readDoc(page)).objects.length).toBe(before + 1);
  const doc = await readDoc(page);
  return doc.objects[doc.objects.length - 1].id;
}

/** Adds a round table, opens its sheet (tap to select, tap again to open) and types the guests in. */
async function addTableWithGuests(page: Page, testInfo: TestInfo, guests: Guest[]): Promise<string> {
  const id = await addRound(page);
  await bar(page, "Done").click();
  const point = centre(await mustRect(page, id));
  await tapAt(page, point, isTouch(testInfo));
  await expect(bar(page, "Delete")).toBeVisible();
  await tapAt(page, point, isTouch(testInfo));
  await expect(sheet(page)).toBeVisible();
  for (const guest of guests) {
    await sheet(page).getByPlaceholder("Type a name").fill(guest.name);
    await sheet(page).getByPlaceholder("Type a name").press("Enter");
  }
  for (const [i, guest] of guests.entries()) {
    if (!guest.note) continue;
    await sheet(page).getByRole("textbox", { name: `Guest ${i + 1} name` }).click();
    await sheet(page).getByRole("textbox", { name: `Guest ${i + 1} note` }).fill(guest.note);
  }
  await sheet(page).getByRole("button", { name: "Done" }).click();
  await expect(sheet(page)).toBeHidden();
  await bar(page, "Done").click();
  return id;
}

async function rename(page: Page, from: string, to: string): Promise<void> {
  await header(page).getByRole("button", { name: `Rename ${from}` }).click();
  const dialog = page.getByRole("dialog", { name: "Rename venue" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(to);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden({ timeout: 15_000 });
  await expect(header(page).getByRole("button", { name: `Rename ${to}` })).toBeVisible();
}

/** Presses on `from`, moves to `to` and keeps holding. Returns the release. */
async function pressAndMove(page: Page, from: Point, to: Point, touch: boolean): Promise<() => Promise<void>> {
  const steps = 8;
  const at = (i: number) => ({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
  if (!touch) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) await page.mouse.move(at(i).x, at(i).y);
    return () => page.mouse.up();
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...from, id: 1 }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...at(i), id: 1 }] });
  }
  return async () => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  };
}

function countSaves(page: Page): () => number {
  let count = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.headers()["next-action"]) count += 1;
  });
  return () => count;
}

async function expectTall(locator: Locator): Promise<void> {
  expect((await locator.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
}

test.beforeEach(async ({ page }) => {
  await loginAs(page, "A");
});

test("1. edits persist across a reload and match the database row", async ({ page }, testInfo) => {
  const id = await newPattern();
  await openPattern(page, id);
  await expect(header(page).getByRole("button", { name: "Back", exact: true })).toBeVisible();
  await expect(header(page).getByRole("button", { name: "Export" })).toBeVisible();

  await addRound(page);
  await bar(page, "Done").click();
  await addTableWithGuests(page, testInfo, [{ name: "Ana", note: "vegetarian" }]);
  await expect(saveStatus(page)).toHaveText("Saved", { timeout: 15_000 });
  await expect.poll(() => storedDoc(id)).toEqual(await readDoc(page));

  await page.reload();
  await waitForStage(page);
  const doc = (await readDoc(page)) as unknown as { objects: TableDoc[] };
  expect(doc.objects.filter((o) => o.kind === "round")).toHaveLength(2);
  expect(doc.objects.flatMap((o) => o.guests ?? [])).toEqual([
    expect.objectContaining({ name: "Ana", note: "vegetarian" }),
  ]);
  expect(await storedDoc(id)).toEqual(doc);
});

test("2. nothing saves while a drag is still held; one save follows the drop", async ({ page }, testInfo) => {
  const id = await newPattern();
  await openPattern(page, id);
  const saves = countSaves(page);
  const table = await addRound(page);
  await expectSaved(page);
  const before = saves();

  const from = centre(await mustRect(page, table));
  const release = await pressAndMove(page, from, { x: from.x + 50, y: from.y + 30 }, isTouch(testInfo));
  await page.waitForTimeout(2000);
  expect(saves()).toBe(before);
  await expect(saveStatus(page)).toHaveText("Saved");

  await release();
  await expect.poll(saves, { timeout: 2500 }).toBe(before + 1);
  await expect(saveStatus(page)).toHaveText("Saved", { timeout: 15_000 });
  expect(saves()).toBe(before + 1);
});

test("3. offline: quiet retries, then Not saved + one toast; the leave warning; back online saves", async ({
  page,
  context,
}) => {
  const id = await newPattern();
  await openPattern(page, id);

  await context.setOffline(true);
  await addRound(page);
  await expect(saveStatus(page)).toHaveText("Saving…");
  await expect(saveStatus(page)).toContainText("Not saved", { timeout: 25_000 });
  await expect(saveStatus(page).getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.getByText(FAILED)).toHaveCount(1);

  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.type());
    void dialog.dismiss();
  });
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => dialogs).toEqual(["beforeunload"]);
  expect(page.isClosed()).toBe(false);

  await context.setOffline(false);
  await expect(saveStatus(page)).toHaveText("Saved", { timeout: 15_000 });
  expect(((await storedDoc(id)) as Doc).objects).toHaveLength(1);

  await page.close({ runBeforeUnload: true });
  await expect.poll(() => page.isClosed()).toBe(true);
  expect(dialogs).toEqual(["beforeunload"]);
});

test("4. signed out: explains, keeps the edit, and Retry saves after signing in again", async ({ page, context }) => {
  const id = await newPattern();
  await openPattern(page, id);

  await context.clearCookies();
  await addRound(page);
  await expect(saveStatus(page)).toContainText("Not saved", { timeout: 25_000 });
  await expect(page.getByText(SIGNED_OUT)).toHaveCount(1);
  await expect(page).toHaveURL(new RegExp(`/patterns/${id}$`));
  expect((await readDoc(page)).objects).toHaveLength(1);
  const retry = saveStatus(page).getByRole("button", { name: "Retry" });
  await expectTall(retry);

  await loginAs(page, "A");
  await retry.click();
  await expect(saveStatus(page)).toHaveText("Saved", { timeout: 15_000 });
  await page.reload();
  await waitForStage(page);
  expect((await readDoc(page)).objects).toHaveLength(1);
});

test("5. Back saves the pending change first, then opens the dashboard", async ({ page }) => {
  const id = await newPattern("Back venue");
  await openPattern(page, id);
  await addRound(page);
  await header(page).getByRole("button", { name: "Back", exact: true }).click();

  await expect(page).toHaveURL(/\/patterns$/, { timeout: 15_000 });
  const card = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Back venue" }) });
  await expect(card.getByText("Edited just now")).toBeVisible();
  expect(((await storedDoc(id)) as Doc).objects).toHaveLength(1);

  await card.getByRole("link", { name: "Back venue" }).click();
  await waitForStage(page);
  expect((await readDoc(page)).objects).toHaveLength(1);
});

test("6. rename from the header keeps unsaved edits; export uses the current title and doc", async ({
  page,
}, testInfo) => {
  const id = await newPattern("Rename venue");
  await openPattern(page, id);
  await addTableWithGuests(page, testInfo, [{ name: "Ana", note: "vegetarian" }]);
  await expect(saveStatus(page)).toHaveText("Saved", { timeout: 15_000 });

  await rename(page, "Rename venue", "Party");
  await addRound(page);
  await bar(page, "Done").click();
  await rename(page, "Party", "Birthday party");
  await expect(page.getByText("Loading…")).toHaveCount(0);
  expect((await readDoc(page)).objects).toHaveLength(2);

  await header(page).getByRole("button", { name: "Export" }).click();
  const button = page.getByRole("dialog").getByRole("button", { name: /PDF file/ });
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  expect(download.suggestedFilename()).toBe("birthday-party-guest-list.pdf");
  const lines = (await readPdfPages(new Uint8Array(await readFile(await download.path())))).flat();
  expect(lines[0]).toBe("Birthday party");
  expect(lines).toContain("Ana (vegetarian)");
  expect(lines).toContain("Total guests: 1");

  await expect(saveStatus(page)).toHaveText("Saved", { timeout: 15_000 });
  expect(((await storedDoc(id)) as Doc).objects).toHaveLength(2);
});

test("7. someone else's, a missing and a malformed id show the same not-found page", async ({ page }) => {
  const id = await newPattern();
  await loginAs(page, "B");
  for (const path of [`/patterns/${id}`, `/patterns/${crypto.randomUUID()}`, "/patterns/not-a-uuid"]) {
    await page.goto(path);
    await expect(page.getByText(NOT_FOUND)).toBeVisible();
    const back = page.getByRole("link", { name: "Back to your venues" });
    await expectTall(back);
    await expect(back).toHaveAttribute("href", "/patterns");
  }
});

test("8. a stored doc that fails validation shows an error page and is not overwritten", async ({ page }) => {
  const id = await newPattern();
  const { client } = await sessionFor("A");
  const { error } = await client.from("patterns").update({ doc: { version: 2 } }).eq("id", id);
  expect(error).toBeNull();

  await page.goto(`/patterns/${id}`);
  await expect(page.getByText(LOAD_ERROR)).toBeVisible();
  await expectTall(page.getByRole("link", { name: "Back to your venues" }));
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(await storedDoc(id)).toEqual({ version: 2 });
});

test("9. header layout: two rows on a portrait phone, one row when wide; no page scroll", async ({ page }, testInfo) => {
  const portrait = testInfo.project.name === "mobile";
  if (portrait) await page.setViewportSize({ width: 390, height: 844 });
  const title = "A very long venue name that has to be cut off in the editor header";
  const id = await newPattern(title);
  await openPattern(page, id);

  const back = header(page).getByRole("button", { name: "Back", exact: true });
  const titleButton = header(page).getByRole("button", { name: `Rename ${title}` });
  const exportButton = header(page).getByRole("button", { name: "Export" });
  for (const button of [back, titleButton, exportButton]) await expectTall(button);

  const backBox = await back.boundingBox();
  const statusBox = await saveStatus(page).boundingBox();
  if (!backBox || !statusBox) throw new Error("header items not laid out");
  if (portrait) expect(statusBox.y).toBeGreaterThanOrEqual(backBox.y + backBox.height - 1);
  else expect(Math.abs(statusBox.y + statusBox.height / 2 - (backBox.y + backBox.height / 2))).toBeLessThan(4);

  const widths = portrait ? [390, 360] : [page.viewportSize()?.width ?? 0];
  for (const width of widths) {
    if (portrait) await page.setViewportSize({ width, height: 844 });
    const overflow = await page.evaluate(() => ({
      x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      y: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    }));
    expect(overflow).toEqual({ x: 0, y: 0 });
    const box = await exportButton.boundingBox();
    expect((box?.x ?? Infinity) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
  }
});
