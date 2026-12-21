import { readFile } from "node:fs/promises";
import { expect, test, type Browser, type BrowserContext, type Locator, type Page, type TestInfo } from "@playwright/test";
import { readXlsx } from "../lib/export/readback.test-utils";
import { centre, isTouch, mustRect, readDoc, stagePosition, tapAt, waitForStage } from "./helpers/canvas";
import { loginAs, sessionFor } from "./helpers/login";
import { createPatternAs, seedDocAs } from "./helpers/patterns";

const NOT_FOUND = "This link is off or doesn't exist.";
const NOT_FOUND_HINT = "Ask the person who sent it for a new link.";
const LINK_RE = /\/v\/[A-Za-z0-9_-]{24}$/;

type Guest = { id: string; name: string; note?: string };
type TableDoc = { id: string; kind: string; guests?: Guest[] };

const SEED = {
  version: 1,
  room: { w: 1000, h: 600 },
  objects: [
    {
      id: "t1",
      kind: "round",
      x: 150,
      y: 200,
      w: 120,
      h: 120,
      number: 1,
      name: "Family",
      guests: [
        { id: "g1", name: "Ana", note: "vegetarian" },
        { id: "g2", name: "Marko" },
      ],
    },
    { id: "t2", kind: "round", x: 600, y: 200, w: 120, h: 120, number: 2, guests: [] },
  ],
};

const created: string[] = [];

// The dev server compiles routes on first use, so steps here can be slower than the defaults allow.
test.describe.configure({ timeout: 180_000 });

test.afterEach(async () => {
  const { client } = await sessionFor("A");
  for (const id of created.splice(0)) {
    await client.from("patterns").delete().eq("id", id);
  }
});

async function newSharedVenue(title: string): Promise<string> {
  const id = await createPatternAs("A", title);
  created.push(id);
  await seedDocAs("A", id, SEED);
  return id;
}

/** A fresh, cookie-less context with the same device settings as the project. */
async function viewerContext(browser: Browser, testInfo: TestInfo): Promise<BrowserContext> {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL } = testInfo.project.use;
  return browser.newContext({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL });
}

function header(page: Page): Locator {
  return page.getByRole("banner");
}

function shareSheet(page: Page): Locator {
  return page.getByRole("dialog", { name: "Share this venue" });
}

function linkSwitch(page: Page): Locator {
  return shareSheet(page).getByRole("switch", { name: "Link sharing" });
}

function linkInput(page: Page): Locator {
  return shareSheet(page).getByRole("textbox", { name: "Link" });
}

async function openShare(page: Page): Promise<void> {
  await header(page).getByRole("button", { name: "Share", exact: true }).click();
  await expect(shareSheet(page)).toBeVisible({ timeout: 15_000 });
}

async function closeShare(page: Page): Promise<void> {
  await shareSheet(page).getByRole("button", { name: "Close" }).click();
  await expect(shareSheet(page)).toBeHidden();
}

async function confirm(page: Page, dialog: string, button: string): Promise<void> {
  const alert = page.getByRole("alertdialog", { name: dialog });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: button, exact: true }).click();
  await expect(alert).toBeHidden();
}

async function storedDoc(id: string): Promise<{ objects: TableDoc[] }> {
  const { client } = await sessionFor("A");
  const { data, error } = await client.from("patterns").select("doc").eq("id", id).single();
  if (error) throw new Error(error.message);
  return (data as { doc: { objects: TableDoc[] } }).doc;
}

async function openViewer(viewer: Page, link: string): Promise<void> {
  await viewer.goto(link);
  await waitForStage(viewer);
}

async function tapTable(page: Page, testInfo: TestInfo, id: string): Promise<void> {
  await tapAt(page, centre(await mustRect(page, id)), isTouch(testInfo));
}

function guestSheet(page: Page, name: string): Locator {
  return page.getByRole("dialog", { name });
}

async function viewerXlsx(viewer: Page): Promise<string[]> {
  await viewer.getByRole("button", { name: "Export" }).click();
  const button = viewer.getByRole("dialog").getByRole("button", { name: /Excel file/ });
  const [download] = await Promise.all([viewer.waitForEvent("download"), button.click()]);
  const sheet = await readXlsx(new Uint8Array(await readFile(await download.path())));
  return sheet.columnA;
}

/** Collects the bodies of the document and RSC/fetch responses the page receives. */
function recordBodies(page: Page): () => Promise<string[]> {
  const pending: Promise<string>[] = [];
  page.on("response", (response) => {
    const type = response.request().resourceType();
    if (type === "document" || type === "fetch" || type === "xhr") {
      pending.push(response.text().catch(() => ""));
    }
  });
  return () => Promise.all(pending);
}

test("share, view, notes, regenerate, turn off and on again", async ({ page, browser }, testInfo) => {
  const title = `Share venue ${testInfo.project.name}`;
  const id = await newSharedVenue(title);
  const links: string[] = [];

  await loginAs(page, "A");
  const context = await viewerContext(browser, testInfo);
  const viewer = await context.newPage();

  await test.step("1. the creator turns the link on", async () => {
    await page.goto(`/patterns/${id}`);
    await waitForStage(page);
    await expect(header(page).getByRole("status")).toHaveText("Saved");
    const share = header(page).getByRole("button", { name: "Share", exact: true });
    expect((await share.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await openShare(page);
    await expect(linkSwitch(page)).not.toBeChecked();
    await expect(linkInput(page)).toHaveCount(0);
    await linkSwitch(page).click();
    await expect(linkInput(page)).toBeVisible({ timeout: 15_000 });
    await expect(linkSwitch(page)).toBeChecked();
    const link = await linkInput(page).inputValue();
    expect(link).toMatch(LINK_RE);
    links.push(link);
  });

  await test.step("2. the viewer sees the venue read-only, without notes", async () => {
    const bodies = recordBodies(viewer);
    await openViewer(viewer, links[0]);
    await expect(viewer.getByRole("heading", { name: title })).toBeVisible();
    await expect(viewer).toHaveTitle(`${title} – Table Pattern Maker`);
    await expect(viewer.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
    await expect(viewer.getByRole("button", { name: "Share", exact: true })).toHaveCount(0);
    await expect(viewer.getByRole("toolbar")).toHaveCount(0);
    await expect(viewer.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);

    await tapTable(viewer, testInfo, "t1");
    const family = guestSheet(viewer, "Table 1 · Family");
    await expect(family).toBeVisible();
    await expect(family.getByText("Ana")).toBeVisible();
    await expect(family.getByText("Marko")).toBeVisible();
    await expect(family.getByText("2 guests")).toBeVisible();
    expect(await viewer.content()).not.toContain("vegetarian");
    for (const body of await bodies()) expect(body).not.toContain("vegetarian");
    await family.getByRole("button", { name: "Close" }).click();
    await expect(family).toBeHidden();

    await tapTable(viewer, testInfo, "t2");
    const empty = guestSheet(viewer, "Table 2");
    await expect(empty.getByText("No guests at this table yet.")).toBeVisible();
    await empty.getByRole("button", { name: "Close" }).click();
    await expect(empty).toBeHidden();
  });

  await test.step("3. the viewer's Excel has guests but no notes", async () => {
    const column = await viewerXlsx(viewer);
    expect(column).toContain("- Ana");
    expect(column.join("\n")).not.toContain("vegetarian");
  });

  await test.step("4. with notes allowed, the viewer sees them after a reload", async () => {
    const notes = shareSheet(page).getByRole("switch", { name: "Show notes to viewers" });
    await expect(notes).not.toBeChecked();
    await notes.click();
    await expect(notes).toBeChecked({ timeout: 15_000 });
    await closeShare(page);

    await openViewer(viewer, links[0]);
    await tapTable(viewer, testInfo, "t1");
    await expect(guestSheet(viewer, "Table 1 · Family").getByText("vegetarian")).toBeVisible();
    await guestSheet(viewer, "Table 1 · Family").getByRole("button", { name: "Close" }).click();
    expect(await viewerXlsx(viewer)).toContain("- Ana (vegetarian)");
  });

  await test.step("5. Share saves a pending edit before it opens", async () => {
    await tapTable(page, testInfo, "t2");
    await expect(page.getByRole("button", { name: "Delete", exact: true })).toBeVisible();
    await tapTable(page, testInfo, "t2");
    const sheet = page.getByRole("dialog", { name: "Table 2" });
    await expect(sheet).toBeVisible();
    await sheet.getByPlaceholder("Type a name").fill("Jovan");
    await sheet.getByPlaceholder("Type a name").press("Enter");
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toBeHidden();
    expect((await readDoc(page)).objects).toHaveLength(2);

    await header(page).getByRole("button", { name: "Share", exact: true }).click();
    await expect(shareSheet(page)).toBeVisible({ timeout: 20_000 });
    const t2 = (await storedDoc(id)).objects.find((o) => o.id === "t2");
    expect(t2?.guests?.map((g) => g.name)).toEqual(["Jovan"]);
    await expect(shareSheet(page).getByText("Your latest changes aren't saved yet")).toHaveCount(0);

    await openViewer(viewer, links[0]);
    await tapTable(viewer, testInfo, "t2");
    await expect(guestSheet(viewer, "Table 2").getByText("Jovan")).toBeVisible();
    await expect(guestSheet(viewer, "Table 2").getByText("1 guest")).toBeVisible();
  });

  await test.step("6. Generate new link: Cancel keeps it, confirm kills the old link", async () => {
    const regenerate = shareSheet(page).getByRole("button", { name: "Generate new link" });
    await regenerate.click();
    await confirm(page, "Make a new link?", "Cancel");
    await expect(linkInput(page)).toHaveValue(links[0]);

    await regenerate.click();
    await confirm(page, "Make a new link?", "Make new link");
    await expect(linkInput(page)).not.toHaveValue(links[0], { timeout: 15_000 });
    const link = await linkInput(page).inputValue();
    expect(link).toMatch(LINK_RE);
    links.push(link);

    await viewer.goto(links[0]);
    await expect(viewer.getByText(NOT_FOUND)).toBeVisible();
    await openViewer(viewer, links[1]);
    await expect(viewer.getByRole("heading", { name: title })).toBeVisible();
  });

  await test.step("7. turning off kills the link; turning on gives a new one", async () => {
    await linkSwitch(page).click();
    await confirm(page, "Turn off the link?", "Cancel");
    await expect(linkSwitch(page)).toBeChecked();
    await expect(linkInput(page)).toHaveValue(links[1]);

    await linkSwitch(page).click();
    await confirm(page, "Turn off the link?", "Turn off");
    await expect(linkInput(page)).toHaveCount(0, { timeout: 15_000 });
    await expect(linkSwitch(page)).not.toBeChecked();

    await viewer.goto(links[1]);
    await expect(viewer.getByText(NOT_FOUND)).toBeVisible();

    await linkSwitch(page).click();
    await expect(linkInput(page)).toBeVisible({ timeout: 15_000 });
    const link = await linkInput(page).inputValue();
    expect(link).toMatch(LINK_RE);
    expect(links).not.toContain(link);
    await openViewer(viewer, link);
    await expect(viewer.getByRole("heading", { name: title })).toBeVisible();
  });

  await context.close();
});

test("8. malformed and unknown tokens show the same not-found page", async ({ page }) => {
  const random = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) =>
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b % 64],
  ).join("");
  for (const path of ["/v/not-a-token", `/v/${random}`]) {
    await page.goto(path);
    await expect(page.getByText(NOT_FOUND)).toBeVisible();
    await expect(page.getByText(NOT_FOUND_HINT)).toBeVisible();
    // Next adds its own `noindex` tags on not-found output; ours (from app/v/layout.tsx) must be there too.
    await expect(page.locator('meta[name="robots"][content="noindex, nofollow"]')).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
    await expect(page.getByRole("link")).toHaveCount(0);
  }
});

test("9. viewer layout on a phone: one header row, no sideways scroll, zoom works", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "mobile project only");
  const title = "A very long venue name that has to be cut off in the viewer header bar";
  const id = await newSharedVenue(title);
  const { client } = await sessionFor("A");
  const { data, error } = await client
    .from("patterns")
    .update({ share_enabled: true })
    .eq("id", id)
    .select("share_token")
    .single();
  if (error || !data) throw new Error(error?.message ?? "no row");
  const link = `/v/${(data as { share_token: string }).share_token}`;

  for (const size of [
    { width: 390, height: 844 },
    { width: 915, height: 412 },
  ]) {
    await page.setViewportSize(size);
    await openViewer(page, link);
    const heading = page.getByRole("heading", { name: title });
    const exportButton = page.getByRole("button", { name: "Export" });
    const h = await heading.boundingBox();
    const e = await exportButton.boundingBox();
    if (!h || !e) throw new Error("header not laid out");
    expect(Math.abs(h.y + h.height / 2 - (e.y + e.height / 2))).toBeLessThan(4);
    expect(e.x + e.width).toBeLessThanOrEqual(size.width);
    expect(e.height).toBeGreaterThanOrEqual(44);
    const overflow = await page.evaluate(() => ({
      x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      y: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    }));
    expect(overflow).toEqual({ x: 0, y: 0 });

    const fitted = await stagePosition(page);
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(async () => (await stagePosition(page)).scale).toBeGreaterThan(fitted.scale);
    await page.getByRole("button", { name: "Zoom out" }).click();
    await page.getByRole("button", { name: "Zoom out" }).click();
    await expect.poll(async () => (await stagePosition(page)).scale).toBeLessThan(fitted.scale);
    await page.getByRole("button", { name: "Fit" }).click();
    await expect.poll(async () => (await stagePosition(page)).scale).toBeCloseTo(fitted.scale, 5);
  }
});

test("10. editor header: Share fits next to Export in every save state", async ({ page, context }, testInfo) => {
  const portrait = testInfo.project.name === "mobile";
  const widths = portrait ? [390, 360] : [page.viewportSize()?.width ?? 0];
  const id = await newSharedVenue("A very long venue name that has to be cut off in the editor header");
  await loginAs(page, "A");
  await page.goto(`/patterns/${id}`);
  await waitForStage(page);
  const status = header(page).getByRole("status");
  const exportButton = header(page).getByRole("button", { name: "Export" });
  const share = header(page).getByRole("button", { name: "Share", exact: true });

  async function expectFits(state: string) {
    for (const width of widths) {
      if (portrait) await page.setViewportSize({ width, height: 844 });
      const overflowX = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflowX, `${state} @${width}`).toBe(0);
      const e = await exportButton.boundingBox();
      const s = await share.boundingBox();
      const st = await status.boundingBox();
      if (!e || !s || !st) throw new Error("header not laid out");
      expect(s.x + s.width, `${state} @${width}: Share inside`).toBeLessThanOrEqual(width);
      expect(s.x, `${state} @${width}: Share after Export`).toBeGreaterThanOrEqual(e.x + e.width);
      expect(Math.abs(s.y - e.y), `${state} @${width}: same row`).toBeLessThan(2);
      expect(s.height).toBeGreaterThanOrEqual(44);
      for (const button of [exportButton, share]) {
        const clipped = await button.evaluate((el) => el.scrollWidth > el.clientWidth);
        expect(clipped, `${state} @${width}: label not cut`).toBe(false);
      }
      const retry = status.getByRole("button", { name: "Retry" });
      if (await retry.count()) {
        const r = await retry.boundingBox();
        if (!r) throw new Error("Retry not laid out");
        expect(r.x + r.width, `${state} @${width}: Retry before Export`).toBeLessThanOrEqual(e.x);
        expect(await retry.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(false);
      }
    }
  }

  await expect(status).toHaveText("Saved");
  await expectFits("saved");

  await context.setOffline(true);
  await page.getByRole("button", { name: "Round table", exact: true }).click();
  await expect(status).toHaveText("Saving…");
  await expectFits("saving");
  await expect(status).toContainText("Not saved", { timeout: 30_000 });
  await expectFits("error");
  await context.setOffline(false);
});
