import { expect, test, type Page } from "@playwright/test";
import {
  canvasRect,
  centre,
  dragFrom,
  isTouch,
  mustRect,
  nodeRect,
  readDoc,
  stagePosition,
  tapAt,
  waitForStage,
  type Rect,
} from "./helpers/canvas";

const NO_ROOM = "No room there";

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/editor");
  await waitForStage(page);
});

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

/** Presses an add button and returns the id of the new (selected) object. */
async function add(page: Page, name: string): Promise<string> {
  const before = (await readDoc(page)).objects.length;
  await button(page, name).click();
  await expect.poll(async () => (await readDoc(page)).objects.length).toBe(before + 1);
  const doc = await readDoc(page);
  return doc.objects[doc.objects.length - 1].id;
}

async function done(page: Page): Promise<void> {
  await button(page, "Done").click();
  await expect(button(page, "Round table")).toBeVisible();
}

function inside(inner: Rect, outer: Rect): boolean {
  return (
    inner.x >= outer.x - 0.5 &&
    inner.y >= outer.y - 0.5 &&
    inner.x + inner.width <= outer.x + outer.width + 0.5 &&
    inner.y + inner.height <= outer.y + outer.height + 0.5
  );
}

test("1. adds one object of each kind", async ({ page }) => {
  for (const name of ["Round table", "Rect table", "Wall", "Area"]) {
    await add(page, name);
    await done(page);
  }
  const kinds = (await readDoc(page)).objects.map((o) => o.kind).sort();
  expect(kinds).toEqual(["area", "rect", "round", "wall"]);
});

test("2. NO SPACE area blocks a dropped table, which snaps back with a toast", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const tableId = await add(page, "Round table");
  await done(page);
  const areaId = await add(page, "Area");

  await button(page, "Edit").click();
  const dialog = page.getByRole("dialog", { name: "Edit area" });
  await dialog.getByRole("checkbox", { name: "NO SPACE (nothing can go here)" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await readDoc(page)).objects.find((o) => o.id === areaId)?.noSpace).toBe(true);
  await done(page);

  await tapAt(page, centre(await mustRect(page, tableId)), touch);
  await expect(button(page, "Delete")).toBeVisible();
  // Measured after selecting: the selection outline is wider than the normal one.
  const tableRect = await mustRect(page, tableId);
  const before = await readDoc(page);

  await dragFrom(page, centre(tableRect), centre(await mustRect(page, areaId)), touch);

  await expect(page.getByText(NO_ROOM)).toBeVisible();
  expect(await readDoc(page)).toEqual(before);
  await expect
    .poll(async () => {
      const r = await mustRect(page, tableId);
      return Math.abs(r.x - tableRect.x) + Math.abs(r.y - tableRect.y);
    })
    .toBeLessThan(1);
});

test("3. dragging an unselected table pans the view instead", async ({ page }, testInfo) => {
  const tableId = await add(page, "Round table");
  await done(page);
  const before = await readDoc(page);
  const stageBefore = await stagePosition(page);
  const from = centre(await mustRect(page, tableId));

  await dragFrom(page, from, { x: from.x + 60, y: from.y + 40 }, isTouch(testInfo));

  expect(await readDoc(page)).toEqual(before);
  const stageAfter = await stagePosition(page);
  expect(Math.abs(stageAfter.x - stageBefore.x - 60)).toBeLessThan(3);
  expect(Math.abs(stageAfter.y - stageBefore.y - 40)).toBeLessThan(3);
});

test("4. Rotate 90° swaps the rect table's width and height", async ({ page }) => {
  const id = await add(page, "Rect table");
  const before = (await readDoc(page)).objects.find((o) => o.id === id);
  await button(page, "Rotate 90°").click();
  await expect
    .poll(async () => {
      const o = (await readDoc(page)).objects.find((obj) => obj.id === id);
      return o && { w: o.w, h: o.h };
    })
    .toEqual({ w: before?.h, h: before?.w });
});

test("5. Delete asks first; Cancel keeps the table, Delete removes it", async ({ page }) => {
  await add(page, "Round table");
  await button(page, "Delete").click();
  let dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Delete table 1?")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect((await readDoc(page)).objects).toHaveLength(1);

  await button(page, "Delete").click();
  dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect.poll(async () => (await readDoc(page)).objects).toHaveLength(0);
  await expect(button(page, "Round table")).toBeVisible();
});

test("6. the first tap selects a table, the second one opens it", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const id = await add(page, "Round table");
  await done(page);
  const point = centre(await mustRect(page, id));
  const tapped = page.getByTestId("tapped-table");

  await tapAt(page, point, touch);
  await expect(button(page, "Delete")).toBeVisible();
  await expect(tapped).toHaveText("");

  await tapAt(page, point, touch);
  await expect(tapped).toHaveText(id);
});

test("7. the room handle resizes the room, and refuses to cut off a table", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await add(page, "Round table");
  await done(page);
  await button(page, "Zoom out").click();
  await button(page, "Zoom out").click();

  expect(await nodeRect(page, "room-handle")).toBeNull();
  const room = await mustRect(page, "room");
  await tapAt(page, { x: room.x + 12, y: room.y + 12 }, touch);
  await expect(page.getByText("Drag the corner to resize the room")).toBeVisible();

  const handle = centre(await mustRect(page, "room-handle"));
  await dragFrom(page, handle, { x: handle.x + 40, y: handle.y + 30 }, touch);
  await expect.poll(async () => (await readDoc(page)).room.w).toBeGreaterThan(1000);
  const grown = await readDoc(page);
  expect(grown.room.h).toBeGreaterThan(600);

  const stage = await stagePosition(page);
  const canvas = await canvasRect(page);
  const target = { x: canvas.x + stage.x + 420 * stage.scale, y: canvas.y + stage.y + 240 * stage.scale };
  await dragFrom(page, centre(await mustRect(page, "room-handle")), target, touch);

  await expect(page.getByText(NO_ROOM)).toBeVisible();
  expect(await readDoc(page)).toEqual(grown);
});

test("8. Fit shows the whole room after zooming in", async ({ page }) => {
  await button(page, "Zoom in").click();
  await button(page, "Zoom in").click();
  await button(page, "Fit").click();
  await expect.poll(async () => inside(await mustRect(page, "room"), await canvasRect(page))).toBe(true);
});

test("9. the bar is a left rail on a short landscape screen and at the bottom otherwise", async ({ page }, testInfo) => {
  const bar = await page.getByRole("toolbar", { name: "Editor tools" }).boundingBox();
  const viewport = page.viewportSize();
  if (!bar || !viewport) throw new Error("no layout");
  if (testInfo.project.name === "mobile-landscape") {
    expect(bar.x).toBeLessThan(2);
    expect(bar.height).toBeGreaterThan(bar.width);
  } else {
    expect(bar.y + bar.height).toBeGreaterThan(viewport.height - 2);
    expect(bar.width).toBeGreaterThan(bar.height);
  }
  for (const name of ["Round table", "Rect table", "Wall", "Area"]) {
    const box = await button(page, name).boundingBox();
    expect(box?.height ?? 0, name).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0, name).toBeGreaterThanOrEqual(44);
  }
});

test("10. read-only hides the bar and the first tap opens a table", async ({ page }, testInfo) => {
  const id = await add(page, "Round table");
  await page.getByRole("switch", { name: "Read-only" }).click();
  await expect(button(page, "Round table")).toBeHidden();
  await expect(page.getByRole("toolbar", { name: "Editor tools" })).toBeHidden();
  await expect(button(page, "Fit")).toBeVisible();

  await tapAt(page, centre(await mustRect(page, id)), isTouch(testInfo));
  await expect(page.getByTestId("tapped-table")).toHaveText(id);
});
