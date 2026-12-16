import { readFile } from "node:fs/promises";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { readPdfPages, readXlsx } from "../lib/export/readback.test-utils";
import { centre, isTouch, mustRect, readDoc, tapAt, waitForStage } from "./helpers/canvas";

const SECTION_7 = [
  "Table no. 1 (Family):",
  "- Ana (vegetarian)",
  "- Marko",
  "",
  "Guests: 2",
  "",
  "Table no. 2:",
  "- Jovan",
  "",
  "Guests: 1",
  "",
  "Total guests: 3",
];

function bar(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

function dialog(page: Page) {
  return page.getByRole("dialog");
}

/** Adds a round table, then taps it twice (select, then open) and types its name and guests into the sheet. */
async function addTable(page: Page, testInfo: TestInfo, name: string, guests: { name: string; note?: string }[]) {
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
  await expect(dialog(page)).toBeVisible();

  if (name) await dialog(page).getByRole("textbox", { name: "Name (optional)" }).fill(name);
  for (const guest of guests) {
    await dialog(page).getByPlaceholder("Type a name").fill(guest.name);
    await dialog(page).getByPlaceholder("Type a name").press("Enter");
  }
  for (const [i, guest] of guests.entries()) {
    if (!guest.note) continue;
    await dialog(page).getByRole("textbox", { name: `Guest ${i + 1} name` }).click();
    await dialog(page).getByRole("textbox", { name: `Guest ${i + 1} note` }).fill(guest.note);
  }
  await dialog(page).getByRole("button", { name: "Done" }).click();
  await expect(dialog(page)).toBeHidden();
  await bar(page, "Done").click();
}

async function exportAs(page: Page, choice: "PDF file" | "Excel file"): Promise<{ name: string; bytes: Uint8Array }> {
  await bar(page, "Export").click();
  await expect(dialog(page).getByRole("heading", { name: "Download guest list" })).toBeVisible();
  const button = dialog(page).getByRole("button", { name: new RegExp(choice) });
  expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  await expect(dialog(page)).toBeHidden();
  const path = await download.path();
  return { name: download.suggestedFilename(), bytes: new Uint8Array(await readFile(path)) };
}

test("export the guest list as PDF and Excel, with and without notes", async ({ page }, testInfo) => {
  await page.goto("/dev/editor");
  await waitForStage(page);

  // 1. Two tables: "Family" with Ana (vegetarian) + Marko, and table 2 with Jovan.
  await addTable(page, testInfo, "Family", [{ name: "Ana", note: "vegetarian" }, { name: "Marko" }]);
  await addTable(page, testInfo, "", [{ name: "Jovan" }]);

  // 2. PDF: the file name, then the title and the §7 lines read back (guests as bullets, no "- ").
  const pdf = await exportAs(page, "PDF file");
  expect(pdf.name).toBe("dev-venue-guest-list.pdf");
  const pdfLines = (await readPdfPages(pdf.bytes)).flat();
  const expectedPdf = SECTION_7.filter(Boolean).map((line) => line.replace(/^- /, ""));
  expect(pdfLines).toEqual(["Dev venue", ...expectedPdf, "Page 1 of 1"]);

  // 3. Excel: the title in A1, row 2 empty, then the §7 lines.
  const xlsx = await exportAs(page, "Excel file");
  expect(xlsx.name).toBe("dev-venue-guest-list.xlsx");
  const sheet = await readXlsx(xlsx.bytes);
  expect(sheet.sheetNames).toEqual(["Guest list"]);
  expect(sheet.columnA).toEqual(["Dev venue", "", ...SECTION_7]);

  // 4. Notes off → no "vegetarian".
  await page.getByRole("switch", { name: "Notes in export" }).click();
  const noNotes = await readXlsx((await exportAs(page, "Excel file")).bytes);
  expect(noNotes.columnA).toContain("- Ana");
  expect(noNotes.columnA.join("\n")).not.toContain("vegetarian");
});
