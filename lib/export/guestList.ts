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

function guestLine(guest: Guest, includeNotes: boolean): string {
  return `- ${guest.name}${includeNotes ? suffix(guest.note) : ""}`;
}

function tableLines(table: Table, labels: ExportLabels, includeNotes: boolean): string[] {
  return [
    `${labels.table} ${table.number}${suffix(table.name)}:`,
    ...table.guests.map((g) => guestLine(g, includeNotes)),
    "",
    `${labels.guests} ${table.guests.length}`,
    "",
  ];
}

/** The guest list as lines, exactly per PRD §7 (join with `toTxt`). */
export function buildGuestList(doc: PatternDoc, { includeNotes, labels = defaultExportLabels() }: GuestListOptions): string[] {
  const tables = doc.objects.filter(isTable).sort((a, b) => a.number - b.number);
  const total = tables.reduce((sum, table) => sum + table.guests.length, 0);
  return [...tables.flatMap((table) => tableLines(table, labels, includeNotes)), `${labels.total} ${total}`];
}
