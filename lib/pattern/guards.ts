import { LIMITS, isTable, type PatternDoc } from "./schema";

export function canAddGuest(doc: PatternDoc, tableId: string): boolean {
  const table = doc.objects.find((o) => o.id === tableId);
  return table !== undefined && isTable(table) && table.guests.length < LIMITS.guestsPerTable;
}
