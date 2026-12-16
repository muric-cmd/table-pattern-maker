import { t } from "@/lib/i18n";
import type { GuestBlock } from "./guestList";

/** Always typed String, so a guest named `=1+1` or `+381…` stays literal text and never becomes a formula. */
export type XlsxCell = { value: string; type: StringConstructor; fontWeight?: "bold"; fontSize?: number } | null;
export type XlsxRow = XlsxCell[];

const TITLE_FONT_SIZE = 14;
/** Column A width, in characters. */
const COLUMN_WIDTH = 60;
const BOLD_KINDS: ReadonlySet<GuestBlock["kind"]> = new Set(["tableHeader", "total"]);

function blockRow(block: GuestBlock): XlsxRow {
  if (block.kind === "blank") return [null];
  return [{ value: block.text, type: String, ...(BOLD_KINDS.has(block.kind) && { fontWeight: "bold" as const }) }];
}

/** A1 is the bold title, row 2 is empty, then one PRD §7 line per row in column A. */
export function buildXlsxRows(blocks: GuestBlock[], title: string): XlsxRow[] {
  return [
    [{ value: title, type: String, fontWeight: "bold", fontSize: TITLE_FONT_SIZE }],
    [null],
    ...blocks.map(blockRow),
  ];
}

/** Builds the .xlsx in the browser. write-excel-file loads only here, on demand (NFR-05). */
export async function buildXlsxBlob(rows: XlsxRow[]): Promise<Blob> {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  return writeExcelFile(rows, { sheet: t("export.sheetName"), columns: [{ width: COLUMN_WIDTH }] }).toBlob();
}
