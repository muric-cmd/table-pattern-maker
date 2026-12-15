import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { centre, isTouch, mustRect, nodeTexts, readDoc, tapAt, waitForStage } from "./helpers/canvas";

type Guest = { id: string; name: string; note?: string };
type TableDoc = { id: string; number: number; name?: string; guests: Guest[] };

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/editor");
  await waitForStage(page);
});

function bar(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

function sheet(page: Page) {
  return page.getByRole("dialog");
}

function addField(page: Page) {
  return sheet(page).getByPlaceholder("Type a name");
}

async function table(page: Page, id: string): Promise<TableDoc> {
  const doc = (await readDoc(page)) as unknown as { objects: TableDoc[] };
  const found = doc.objects.find((o) => o.id === id);
  if (!found) throw new Error(`table ${id} not in doc`);
  return found;
}

async function guestNames(page: Page, id: string): Promise<string[]> {
  return (await table(page, id)).guests.map((g) => g.name);
}

/** Adds a round table, deselects it, then taps it twice: the first tap selects, the second opens the sheet. */
async function addAndOpen(page: Page, testInfo: TestInfo): Promise<string> {
  const before = (await readDoc(page)).objects.length;
  await bar(page, "Round table").click();
  await expect.poll(async () => (await readDoc(page)).objects.length).toBe(before + 1);
  const doc = await readDoc(page);
  const id = doc.objects[doc.objects.length - 1].id;
  await bar(page, "Done").click();
  await expect(bar(page, "Round table")).toBeVisible();

  const point = centre(await mustRect(page, id));
  await tapAt(page, point, isTouch(testInfo));
  await expect(bar(page, "Delete")).toBeVisible();
  await tapAt(page, point, isTouch(testInfo));
  await expect(sheet(page)).toBeVisible();
  return id;
}

async function closeSheet(page: Page): Promise<void> {
  await sheet(page).getByRole("button", { name: "Done" }).click();
  await expect(sheet(page)).toBeHidden();
}

test("guest sheet: type, note, remove, save on close, number error", async ({ page }, testInfo) => {
  // 1. Open → "Table 1", the add field has focus (empty table).
  const id = await addAndOpen(page, testInfo);
  await expect(sheet(page).getByRole("heading", { name: "Table 1" })).toBeVisible();
  await expect(addField(page)).toBeFocused();

  // 2. Keyboard only: name, Enter, name, Enter…
  for (const name of ["Ana", "Marko", "Jovan"]) {
    await page.keyboard.type(name);
    await page.keyboard.press("Enter");
  }
  await expect.poll(() => guestNames(page, id)).toEqual(["Ana", "Marko", "Jovan"]);
  await expect(addField(page)).toBeFocused();
  await expect(addField(page)).toHaveValue("");

  // 3. Focus Ana's name → the note input appears → type a note + Enter.
  await sheet(page).getByRole("textbox", { name: "Guest 1 name" }).click();
  const note = sheet(page).getByRole("textbox", { name: "Guest 1 note" });
  await expect(note).toBeVisible();
  await note.fill("vegetarian");
  await note.press("Enter");
  await expect.poll(async () => (await table(page, id)).guests[0].note).toBe("vegetarian");

  // 4. Remove Jovan.
  await sheet(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("textbox", { name: "Guest 3 name" }) })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect.poll(() => guestNames(page, id)).toEqual(["Ana", "Marko"]);

  // 5. Type a name and close with Done (no Enter) → it is saved; the canvas shows 👤 3.
  await addField(page).fill("Petar");
  await closeSheet(page);
  await expect.poll(() => guestNames(page, id)).toEqual(["Ana", "Marko", "Petar"]);
  await expect.poll(() => nodeTexts(page, id)).toContain("👤 3");
  await expect(bar(page, "Delete")).toBeVisible();

  // 6. A second table: a taken number shows the error and saves nothing.
  await bar(page, "Done").click();
  const second = await addAndOpen(page, testInfo);
  const before = await readDoc(page);
  const number = sheet(page).getByRole("textbox", { name: "Number" });
  await expect(number).toHaveValue("2");
  await number.fill("1");
  await number.press("Enter");
  await expect(sheet(page).getByText("Number 1 is already used")).toBeVisible();
  await expect(number).toHaveValue("1");
  expect(await readDoc(page)).toEqual(before);

  await closeSheet(page);
  expect(await readDoc(page)).toEqual(before);
  await tapAt(page, centre(await mustRect(page, second)), isTouch(testInfo));
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).getByRole("textbox", { name: "Number" })).toHaveValue("2");
  await expect(sheet(page).getByText("Number 1 is already used")).toBeHidden();
});

test("7. side panel in short landscape, bottom sheet otherwise", async ({ page }, testInfo) => {
  await addAndOpen(page, testInfo);
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("no viewport");
  const box = async () => {
    const b = await sheet(page).boundingBox();
    if (!b) throw new Error("no sheet box");
    return b;
  };

  if (testInfo.project.name === "mobile-landscape") {
    await expect.poll(async () => Math.abs((await box()).x + (await box()).width - viewport.width)).toBeLessThan(2);
    // D12: full height, min(420px, 60vw) wide. At 915×412 that is 420 wide and 412 tall (see Notes).
    const b = await box();
    expect(b.y).toBeLessThan(1);
    expect(b.height).toBeGreaterThan(viewport.height - 1);
    expect(b.width).toBeLessThanOrEqual(420.5);
    expect(b.width).toBeLessThan(viewport.width / 2);
  } else {
    await expect.poll(async () => Math.abs((await box()).y + (await box()).height - viewport.height)).toBeLessThan(2);
    const b = await box();
    expect(b.height).toBeLessThanOrEqual(viewport.height * 0.85 + 1);
  }

  for (const name of ["Done", "Add"]) {
    const b = await sheet(page).getByRole("button", { name }).boundingBox();
    expect(b?.height ?? 0, name).toBeGreaterThanOrEqual(44);
  }
  const field = await addField(page).boundingBox();
  expect(field?.height ?? 0).toBeGreaterThanOrEqual(44);
});
