import { t } from "@/lib/i18n";
import { canPlace, findFreeSpot, insideRoom, type Point } from "./geometry";
import { canAddGuest } from "./guards";
import { newId } from "./id";
import { isNumberTaken, nextTableNumber } from "./numbering";
import {
  DEFAULTS,
  LIMITS,
  MIN,
  ObjectSchema,
  RoomSchema,
  WALL_THICKNESS,
  isTable,
  type Area,
  type Guest,
  type ObjectKind,
  type PatternDoc,
  type PatternObject,
  type Table,
} from "./schema";

export type Action =
  | { type: "add"; obj: PatternObject }
  | { type: "move"; id: string; x: number; y: number }
  | { type: "resize"; id: string; x: number; y: number; w: number; h: number }
  | { type: "rotate90"; id: string }
  | { type: "delete"; id: string }
  | { type: "updateTable"; id: string; number?: number; name?: string }
  | { type: "updateArea"; id: string; label?: string; noSpace?: boolean }
  | { type: "addGuest"; tableId: string; guest: Guest }
  | { type: "editGuest"; tableId: string; guestId: string; name?: string; note?: string }
  | { type: "removeGuest"; tableId: string; guestId: string }
  | { type: "resizeRoom"; w: number; h: number };

type Box = { x: number; y: number; w: number; h: number };

function sizeOk(obj: PatternObject): boolean {
  switch (obj.kind) {
    case "wall":
      return Math.min(obj.w, obj.h) === WALL_THICKNESS && Math.max(obj.w, obj.h) >= MIN.wallLength;
    case "area":
      return obj.w >= MIN.area && obj.h >= MIN.area;
    default:
      return obj.w >= MIN.table && obj.h >= MIN.table;
  }
}

/** Removes an optional text key when it is blank (D7). */
function omitBlank<T extends object>(obj: T, key: keyof T): T {
  const value = obj[key];
  if (typeof value !== "string" || value.trim() !== "") return obj;
  const copy = { ...obj };
  delete copy[key];
  return copy;
}

/** Rounds geometry (D12), drops blank optional text, then trims and validates via zod (D7, D13). */
function normalize(obj: PatternObject): PatternObject | null {
  const rounded = {
    ...obj,
    x: Math.round(obj.x),
    y: Math.round(obj.y),
    w: Math.round(obj.w),
    h: Math.round(obj.h),
  };
  const cleaned = isTable(rounded)
    ? { ...omitBlank(rounded, "name"), guests: rounded.guests.map((g) => omitBlank(g, "note")) }
    : rounded;
  const parsed = ObjectSchema.safeParse(cleaned);
  return parsed.success && sizeOk(parsed.data) ? parsed.data : null;
}

function findObject(doc: PatternDoc, id: string): PatternObject | undefined {
  return doc.objects.find((o) => o.id === id);
}

function findTable(doc: PatternDoc, id: string): Table | undefined {
  const obj = findObject(doc, id);
  return obj && isTable(obj) ? obj : undefined;
}

/** Validates `candidate` and replaces the object with the same id, or appends it when `isNew`. */
function commit(doc: PatternDoc, candidate: PatternObject, isNew = false): PatternDoc {
  const obj = normalize(candidate);
  if (!obj) return doc;
  const ignoreId = isNew ? undefined : obj.id;
  if (!canPlace(doc, obj, ignoreId)) return doc;
  if (isTable(obj) && isNumberTaken(doc, obj.number, ignoreId)) return doc;
  const objects = isNew ? [...doc.objects, obj] : doc.objects.map((o) => (o.id === obj.id ? obj : o));
  return { ...doc, objects };
}

function sameBox(a: Box, b: Box): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

function setBox(doc: PatternDoc, id: string, toBox: (obj: PatternObject) => Box | null): PatternDoc {
  const obj = findObject(doc, id);
  const box = obj && toBox(obj);
  if (!obj || !box) return doc;
  const rounded = { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.w), h: Math.round(box.h) };
  if (sameBox(obj, rounded)) return doc;
  return commit(doc, { ...obj, ...rounded });
}

function add(doc: PatternDoc, obj: PatternObject): PatternDoc {
  if (doc.objects.length >= LIMITS.objects || findObject(doc, obj.id)) return doc;
  return commit(doc, obj, true);
}

function rotate90(obj: PatternObject): Box | null {
  if (obj.kind === "round") return null;
  return { x: obj.x + (obj.w - obj.h) / 2, y: obj.y + (obj.h - obj.w) / 2, w: obj.h, h: obj.w };
}

function updateTable(doc: PatternDoc, id: string, number?: number, name?: string): PatternDoc {
  const table = findTable(doc, id);
  if (!table) return doc;
  return commit(doc, {
    ...table,
    ...(number !== undefined && { number }),
    ...(name !== undefined && { name }),
  });
}

function updateArea(doc: PatternDoc, id: string, label?: string, noSpace?: boolean): PatternDoc {
  const obj = findObject(doc, id);
  if (obj?.kind !== "area") return doc;
  const next: Area = {
    ...obj,
    ...(label !== undefined && { label }),
    ...(noSpace !== undefined && { noSpace }),
  };
  return commit(doc, next);
}

function addGuest(doc: PatternDoc, tableId: string, guest: Guest): PatternDoc {
  const table = findTable(doc, tableId);
  if (!table || !canAddGuest(doc, tableId) || table.guests.some((g) => g.id === guest.id)) return doc;
  return commit(doc, { ...table, guests: [...table.guests, guest] });
}

function editGuest(
  doc: PatternDoc,
  tableId: string,
  guestId: string,
  changes: { name?: string; note?: string },
): PatternDoc {
  const table = findTable(doc, tableId);
  if (!table?.guests.some((g) => g.id === guestId)) return doc;
  const guests = table.guests.map((g) =>
    g.id === guestId
      ? {
          ...g,
          ...(changes.name !== undefined && { name: changes.name }),
          ...(changes.note !== undefined && { note: changes.note }),
        }
      : g,
  );
  return commit(doc, { ...table, guests });
}

function removeGuest(doc: PatternDoc, tableId: string, guestId: string): PatternDoc {
  const table = findTable(doc, tableId);
  if (!table?.guests.some((g) => g.id === guestId)) return doc;
  return commit(doc, { ...table, guests: table.guests.filter((g) => g.id !== guestId) });
}

function resizeRoom(doc: PatternDoc, w: number, h: number): PatternDoc {
  const parsed = RoomSchema.safeParse({ w: Math.round(w), h: Math.round(h) });
  if (!parsed.success) return doc;
  const room = parsed.data;
  if (room.w === doc.room.w && room.h === doc.room.h) return doc;
  if (!doc.objects.every((o) => insideRoom(o, room))) return doc;
  return { ...doc, room };
}

/** Applies `action`. An illegal (or no-op) action returns the same `doc` reference. Never mutates `doc`. */
export function editorReducer(doc: PatternDoc, action: Action): PatternDoc {
  switch (action.type) {
    case "add":
      return add(doc, action.obj);
    case "move":
      return setBox(doc, action.id, (o) => ({ x: action.x, y: action.y, w: o.w, h: o.h }));
    case "resize":
      return setBox(doc, action.id, (o) => ({
        x: action.x,
        y: action.y,
        w: action.w,
        h: o.kind === "round" ? action.w : action.h,
      }));
    case "rotate90":
      return setBox(doc, action.id, rotate90);
    case "delete":
      return findObject(doc, action.id) ? { ...doc, objects: doc.objects.filter((o) => o.id !== action.id) } : doc;
    case "updateTable":
      return updateTable(doc, action.id, action.number, action.name);
    case "updateArea":
      return updateArea(doc, action.id, action.label, action.noSpace);
    case "addGuest":
      return addGuest(doc, action.tableId, action.guest);
    case "editGuest":
      return editGuest(doc, action.tableId, action.guestId, action);
    case "removeGuest":
      return removeGuest(doc, action.tableId, action.guestId);
    case "resizeRoom":
      return resizeRoom(doc, action.w, action.h);
  }
}

/** Builds a default object of `kind` at the free spot nearest `near` (its centre), or null when there is no space. */
export function createObject(kind: ObjectKind, near: Point, doc: PatternDoc): PatternObject | null {
  const { w, h } = DEFAULTS[kind];
  const spot = findFreeSpot(doc, { kind, x: 0, y: 0, w, h }, near);
  if (!spot) return null;
  const base = { id: newId(), ...spot, w, h };
  switch (kind) {
    case "round":
    case "rect":
      return { ...base, kind, number: nextTableNumber(doc), guests: [] };
    case "wall":
      return { ...base, kind };
    case "area":
      return { ...base, kind, label: t("area.defaultLabel"), noSpace: false };
  }
}
