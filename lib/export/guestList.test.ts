import { describe, expect, it } from "vitest";
import { docWith, round, wall } from "@/lib/pattern/fixtures.test-utils";
import { PRD_FIXTURE, prdDoc } from "./fixtures.test-utils";
import { buildGuestBlocks, buildGuestList, defaultExportLabels } from "./guestList";
import { toTxt } from "./txt";

describe("buildGuestList() + toTxt()", () => {
  it("matches the PRD §7 fixture byte-for-byte", () => {
    expect(toTxt(buildGuestList(prdDoc, { includeNotes: true }))).toBe(PRD_FIXTURE);
  });

  it("drops notes when includeNotes is false", () => {
    const txt = toTxt(buildGuestList(prdDoc, { includeNotes: false }));
    expect(txt).toBe(PRD_FIXTURE.replace("- Ana (vegetarian)", "- Ana"));
  });

  it("prints no parentheses for a table without a name", () => {
    expect(buildGuestList(prdDoc, { includeNotes: true })).toContain("Table no. 2:");
  });

  it("ignores a blank table name and a blank note", () => {
    const doc = docWith([{ ...round("t", 0, 0, 4), name: " ", guests: [{ id: "g", name: "Ana", note: "" }] }]);
    expect(buildGuestList(doc, { includeNotes: true })).toEqual([
      "Table no. 4:",
      "- Ana",
      "",
      "Guests: 1",
      "",
      "Total guests: 1",
    ]);
  });

  it("prints Guests: 0 for an empty table", () => {
    expect(toTxt(buildGuestList(docWith([round("t", 0, 0, 3)]), { includeNotes: true }))).toBe(
      "Table no. 3:\n\nGuests: 0\n\nTotal guests: 0\n",
    );
  });

  it("gives only the total when there are no tables", () => {
    expect(toTxt(buildGuestList(docWith([wall("w", 0, 0)]), { includeNotes: true }))).toBe("Total guests: 0\n");
  });

  it("sorts tables by number, not creation order", () => {
    const doc = docWith([round("a", 0, 0, 10), round("b", 100, 0, 2), round("c", 200, 0, 7)]);
    const headers = buildGuestList(doc, { includeNotes: true }).filter((l) => l.startsWith("Table"));
    expect(headers).toEqual(["Table no. 2:", "Table no. 7:", "Table no. 10:"]);
  });

  it("applies custom labels", () => {
    const labels = { table: "Сто бр.", guests: "Гости:", total: "Укупно гостију:" };
    const lines = buildGuestList(prdDoc, { includeNotes: true, labels });
    expect(lines[0]).toBe("Сто бр. 1 (Family):");
    expect(lines).toContain("Гости: 2");
    expect(lines.at(-1)).toBe("Укупно гостију: 3");
  });

  it("takes the default labels from t()", () => {
    expect(defaultExportLabels()).toEqual({ table: "Table no.", guests: "Guests:", total: "Total guests:" });
  });
});

describe("buildGuestBlocks()", () => {
  it("types every §7 line", () => {
    expect(buildGuestBlocks(prdDoc, { includeNotes: true }).map((b) => b.kind)).toEqual([
      "tableHeader",
      "guest",
      "guest",
      "blank",
      "count",
      "blank",
      "tableHeader",
      "guest",
      "blank",
      "count",
      "blank",
      "total",
    ]);
  });

  it("keeps the exact §7 text (guests keep their leading '- ')", () => {
    const blocks = buildGuestBlocks(prdDoc, { includeNotes: true });
    expect(toTxt(blocks.map((b) => b.text))).toBe(PRD_FIXTURE);
    expect(blocks[1]).toEqual({ kind: "guest", text: "- Ana (vegetarian)" });
  });

  it("is what buildGuestList() returns as text", () => {
    const opts = { includeNotes: false };
    expect(buildGuestBlocks(prdDoc, opts).map((b) => b.text)).toEqual(buildGuestList(prdDoc, opts));
  });

  it("gives a single total block when there are no tables", () => {
    expect(buildGuestBlocks(docWith([]), { includeNotes: true })).toEqual([{ kind: "total", text: "Total guests: 0" }]);
  });

  it("keeps the kinds with translated labels", () => {
    const labels = { table: "Сто бр.", guests: "Гости:", total: "Укупно гостију:" };
    const blocks = buildGuestBlocks(prdDoc, { includeNotes: true, labels });
    expect(blocks[0]).toEqual({ kind: "tableHeader", text: "Сто бр. 1 (Family):" });
    expect(blocks.at(-1)).toEqual({ kind: "total", text: "Укупно гостију: 3" });
  });
});

describe("toTxt()", () => {
  it("joins with \\n and adds a single trailing newline", () => {
    expect(toTxt(["a", "", "b"])).toBe("a\n\nb\n");
  });
});
