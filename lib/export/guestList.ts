import { t } from "@/lib/i18n";
import { isTable, type Guest, type PatternDoc, type Table } from "@/lib/pattern/schema";

export type ExportLabels = { table: string; guests: string; total: string };
export type GuestListOptions = { includeNotes: boolean; labels?: ExportLabels };

export function defaultExportLabels(): ExportLabels {
  return { table: t("export.table"), guests: t("export.guests"), total: t("export.total") };
}

function suffix(text: string | undefined): string {
  const trimmed = text?.trim();
  return trimmed ? ` (${trimmed})` : "";
}

/** One §7 line with what it is, so the PDF and Excel builders style by kind, never by text prefix. */
export type GuestBlock = { kind: "tableHeader" | "guest" | "count" | "total" | "blank"; text: string };

/** Every guest line starts with this (PRD §7). The PDF drops it because it draws real bullets. */
export const GUEST_PREFIX = "- ";

const BLANK: GuestBlock = { kind: "blank", text: "" };

function guestBlock(guest: Guest, includeNotes: boolean): GuestBlock {
  return { kind: "guest", text: `${GUEST_PREFIX}${guest.name}${includeNotes ? suffix(guest.note) : ""}` };
}

function tableBlocks(table: Table, labels: ExportLabels, includeNotes: boolean): GuestBlock[] {
  return [
    { kind: "tableHeader", text: `${labels.table} ${table.number}${suffix(table.name)}:` },
    ...table.guests.map((g) => guestBlock(g, includeNotes)),
    BLANK,
    { kind: "count", text: `${labels.guests} ${table.guests.length}` },
    BLANK,
  ];
}

/** The guest list as typed blocks; their `text`s are exactly the PRD §7 lines. */
export function buildGuestBlocks(
  doc: PatternDoc,
  { includeNotes, labels = defaultExportLabels() }: GuestListOptions,
): GuestBlock[] {
  const tables = doc.objects.filter(isTable).sort((a, b) => a.number - b.number);
  const total = tables.reduce((sum, table) => sum + table.guests.length, 0);
  return [
    ...tables.flatMap((table) => tableBlocks(table, labels, includeNotes)),
    { kind: "total", text: `${labels.total} ${total}` },
  ];
}

/** The guest list as lines, exactly per PRD §7 (join with `toTxt`). */
export function buildGuestList(doc: PatternDoc, opts: GuestListOptions): string[] {
  return buildGuestBlocks(doc, opts).map((block) => block.text);
}
