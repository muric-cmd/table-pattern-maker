import type { PatternDoc } from "@/lib/pattern/schema";
import { downloadBlob } from "./download";
import { exportFilename, type ExportExtension } from "./filename";
import { buildGuestBlocks } from "./guestList";
import { buildPdfBlob, buildPdfDefinition } from "./pdf";
import { buildXlsxBlob, buildXlsxRows } from "./xlsx";

export type ExportFormat = ExportExtension;
export type ExportInput = { doc: PatternDoc; title: string; includeNotes: boolean };

/** Builds the guest list file in the browser, only from `doc`, and downloads it. Rejects if the build fails. */
export async function exportGuestList(format: ExportFormat, { doc, title, includeNotes }: ExportInput): Promise<void> {
  const blocks = buildGuestBlocks(doc, { includeNotes });
  const blob =
    format === "pdf"
      ? await buildPdfBlob(buildPdfDefinition(blocks, title))
      : await buildXlsxBlob(buildXlsxRows(blocks, title));
  downloadBlob(blob, exportFilename(title, format));
}
