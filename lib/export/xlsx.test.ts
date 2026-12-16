// @vitest-environment node
import { describe, expect, it } from "vitest";
import { docWith, round } from "@/lib/pattern/fixtures.test-utils";
import { prdDoc, unicodeDoc } from "./fixtures.test-utils";
import { buildGuestBlocks, buildGuestList, type GuestListOptions } from "./guestList";
import { readXlsx } from "./readback.test-utils";
import { buildXlsxBlob, buildXlsxRows, type XlsxCell } from "./xlsx";

const WITH_NOTES: GuestListOptions = { includeNotes: true };

function rows(doc = prdDoc, opts = WITH_NOTES) {
  return buildXlsxRows(buildGuestBlocks(doc, opts), "Birthday");
}

function cellA(row: XlsxCell[]): XlsxCell {
  return row[0];
}

async function readBack(doc = prdDoc, opts = WITH_NOTES, title = "Birthday") {
  const blob = await buildXlsxBlob(buildXlsxRows(buildGuestBlocks(doc, opts), title));
  return { blob, ...(await readXlsx(new Uint8Array(await blob.arrayBuffer()))) };
}

describe("buildXlsxRows()", () => {
  it("puts the bold 14 pt title in A1 and leaves row 2 empty", () => {
    const [first, second] = rows();
    expect(cellA(first)).toMatchObject({ value: "Birthday", type: String, fontWeight: "bold", fontSize: 14 });
    expect(cellA(second)).toBeNull();
  });

  it("mirrors the §7 lines from row 3, one per row", () => {
    const texts = rows().slice(2).map((row) => cellA(row)?.value ?? "");
    expect(texts).toEqual(buildGuestList(prdDoc, WITH_NOTES));
  });

  it("makes only table headers and the total bold", () => {
    const bold = rows()
      .slice(2)
      .filter((row) => cellA(row)?.fontWeight === "bold")
      .map((row) => cellA(row)?.value);
    expect(bold).toEqual(["Table no. 1 (Family):", "Table no. 2:", "Total guests: 3"]);
  });

  it("types every cell as String", () => {
    const cells = rows().map(cellA).filter((cell) => cell !== null);
    expect(cells.every((cell) => cell.type === String)).toBe(true);
  });
});

describe("buildXlsxBlob()", () => {
  it("writes one sheet 'Guest list' with the title and the §7 lines in column A", async () => {
    const { blob, sheetNames, columnA } = await readBack();
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(sheetNames).toEqual(["Guest list"]);
    expect(columnA).toEqual(["Birthday", "", ...buildGuestList(prdDoc, WITH_NOTES)]);
    expect(columnA).toEqual(
      expect.arrayContaining(["Table no. 1 (Family):", "- Ana (vegetarian)", "Total guests: 3"]),
    );
  });

  it("has no notes when includeNotes is false", async () => {
    const { columnA } = await readBack(prdDoc, { includeNotes: false });
    expect(columnA).toContain("- Ana");
    expect(columnA.join("\n")).not.toContain("vegetarian");
  });

  it("keeps a guest named =1+1 as text, never a formula", async () => {
    const doc = docWith([{ ...round("t", 0, 0, 1), guests: [{ id: "g", name: "=1+1" }, { id: "h", name: "+381 64" }] }]);
    const { columnA, sheetXml } = await readBack(doc);
    expect(columnA).toEqual(expect.arrayContaining(["- =1+1", "- +381 64"]));
    expect(sheetXml).not.toMatch(/<f[\s>]/);
  });

  it("keeps a title that looks like a formula as text", async () => {
    const { columnA, sheetXml } = await readBack(prdDoc, WITH_NOTES, "=SUM(A1)");
    expect(columnA[0]).toBe("=SUM(A1)");
    expect(sheetXml).not.toMatch(/<f[\s>]/);
  });

  it("keeps Serbian Latin and Cyrillic text", async () => {
    const { columnA } = await readBack(unicodeDoc, WITH_NOTES, "Рођендан");
    expect(columnA).toEqual(["Рођендан", "", "Table no. 1 (Рођендан):", "- Đorđe Čavić", "- Рођендан", "", "Guests: 2", "", "Total guests: 2"]);
  });

  it("gives only the title and the total when there are no tables", async () => {
    const { columnA } = await readBack(docWith([]));
    expect(columnA).toEqual(["Birthday", "", "Total guests: 0"]);
  });
});
