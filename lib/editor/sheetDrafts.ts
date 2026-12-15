import type { MessageKey, MessageVars } from "@/lib/i18n";
import { canAddGuest } from "@/lib/pattern/guards";
import { newId } from "@/lib/pattern/id";
import { isNumberTaken, isValidTableNumber } from "@/lib/pattern/numbering";
import type { Action } from "@/lib/pattern/ops";
import type { PatternDoc, Table } from "@/lib/pattern/schema";

export type GuestPart = "name" | "note";
export type GuestField = { guestId: string; part: GuestPart };
/** A text field of the table sheet. */
export type Field = "number" | "name" | "newGuest" | GuestField;

export type GuestDraft = Partial<Record<GuestPart, string>>;
/** Only the fields the user has changed and not yet saved or reverted. */
export type Drafts = {
  number?: string;
  name?: string;
  newGuest?: string;
  guests: Record<string, GuestDraft>;
};

export type FieldError = { error: MessageKey; vars?: MessageVars };
/** An action to dispatch, an error to show, or null (unchanged, or a blank add). */
export type FieldResult = Action | FieldError | null;

export const EMPTY_DRAFTS: Drafts = { guests: {} };

export function isFieldError(result: FieldResult): result is FieldError {
  return result !== null && "error" in result;
}

/** "12" → 12. Anything that isn't plain digits → NaN, which 001 rejects as invalid. */
function parseNumber(value: string): number {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
}

function numberAction(doc: PatternDoc, table: Table, value: string): FieldResult {
  const n = parseNumber(value);
  if (n === table.number) return null;
  if (!isValidTableNumber(n)) return { error: "sheet.numberInvalid" };
  if (isNumberTaken(doc, n, table.id)) return { error: "sheet.numberTaken", vars: { n } };
  return { type: "updateTable", id: table.id, number: n };
}

function guestAction(table: Table, { guestId, part }: GuestField, value: string): FieldResult {
  const guest = table.guests.find((g) => g.id === guestId);
  if (!guest) return null;
  const trimmed = value.trim();
  if (trimmed === (guest[part] ?? "")) return null;
  const base = { type: "editGuest", tableId: table.id, guestId } as const;
  if (part === "note") return { ...base, note: trimmed };
  return trimmed === "" ? { error: "sheet.nameRequired" } : { ...base, name: trimmed };
}

/** What saving `value` into `field` means. Unchanged values never produce an action (no autosave/history noise). */
export function fieldAction(doc: PatternDoc, table: Table, field: Field, value: string): FieldResult {
  switch (field) {
    case "number":
      return numberAction(doc, table, value);
    case "name": {
      const trimmed = value.trim();
      return trimmed === (table.name ?? "") ? null : { type: "updateTable", id: table.id, name: trimmed };
    }
    case "newGuest": {
      const name = value.trim();
      return name === "" ? null : { type: "addGuest", tableId: table.id, guest: { id: newId(), name } };
    }
    default:
      return guestAction(table, field, value);
  }
}

/** Every field that has a draft, in a stable order: the add, the table, then the guests. */
function draftedFields(drafts: Drafts): [Field, string][] {
  const fields: [Field, string | undefined][] = [
    ["newGuest", drafts.newGuest],
    ["number", drafts.number],
    ["name", drafts.name],
  ];
  for (const [guestId, draft] of Object.entries(drafts.guests)) {
    fields.push([{ guestId, part: "name" }, draft.name], [{ guestId, part: "note" }, draft.note]);
  }
  return fields.filter((f): f is [Field, string] => f[1] !== undefined);
}

/** D11: the valid, changed fields as actions. Invalid and unchanged ones are dropped. */
export function flushActions(doc: PatternDoc, table: Table, drafts: Drafts): Action[] {
  return draftedFields(drafts)
    .map(([field, value]) => fieldAction(doc, table, field, value))
    .filter((r): r is Action => r !== null && !isFieldError(r));
}

export function readDraft(drafts: Drafts, field: Field): string | undefined {
  return typeof field === "string" ? drafts[field] : drafts.guests[field.guestId]?.[field.part];
}

export function setDraft(drafts: Drafts, field: Field, value: string): Drafts {
  if (typeof field === "string") return { ...drafts, [field]: value };
  const guest = { ...drafts.guests[field.guestId], [field.part]: value };
  return { ...drafts, guests: { ...drafts.guests, [field.guestId]: guest } };
}

export function dropDraft(drafts: Drafts, field: Field): Drafts {
  if (typeof field === "string") {
    const next = { ...drafts };
    delete next[field];
    return next;
  }
  const guest = { ...drafts.guests[field.guestId] };
  delete guest[field.part];
  const guests = { ...drafts.guests };
  if (Object.keys(guest).length === 0) delete guests[field.guestId];
  else guests[field.guestId] = guest;
  return { ...drafts, guests };
}

/** The toast for a sheet action the reducer rejected. */
export function rejectionKey(doc: PatternDoc, action: Action): MessageKey {
  return action.type === "addGuest" && !canAddGuest(doc, action.tableId) ? "sheet.maxGuests" : "sheet.saveFailed";
}
