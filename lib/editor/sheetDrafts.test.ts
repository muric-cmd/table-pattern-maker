import { describe, expect, it } from "vitest";
import { docWith, round } from "@/lib/pattern/fixtures.test-utils";
import type { Action } from "@/lib/pattern/ops";
import type { PatternDoc, Table } from "@/lib/pattern/schema";
import {
  EMPTY_DRAFTS,
  dropDraft,
  fieldAction,
  flushActions,
  isFieldError,
  readDraft,
  rejectionKey,
  setDraft,
  type Drafts,
} from "./sheetDrafts";

const ana = { id: "g1", name: "Ana" };
const marko = { id: "g2", name: "Marko", note: "vegetarian" };

function setup(): { doc: PatternDoc; table: Table } {
  const table: Table = { ...round("t1", 0, 0, 1), name: "Family", guests: [ana, marko] };
  const doc = docWith([table, round("t2", 200, 0, 2)]);
  return { doc, table };
}

describe("fieldAction: number", () => {
  it("a free number → updateTable", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, "number", "3")).toEqual({ type: "updateTable", id: "t1", number: 3 });
  });

  it("trims spaces around the number", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, "number", " 7 ")).toEqual({ type: "updateTable", id: "t1", number: 7 });
  });

  it("a taken number → numberTaken with the number", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, "number", "2")).toEqual({ error: "sheet.numberTaken", vars: { n: 2 } });
  });

  it.each(["0", "", "2.5", "abc", "10000", "-1", "1e3"])("%j → numberInvalid", (value) => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, "number", value)).toEqual({ error: "sheet.numberInvalid" });
  });

  it("the same number → null", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, "number", "1")).toBeNull();
    expect(fieldAction(doc, table, "number", "01")).toBeNull();
  });
});

describe("fieldAction: table name", () => {
  it("unchanged (also after trim) → null", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, "name", "Family")).toBeNull();
    expect(fieldAction(doc, table, "name", "  Family ")).toBeNull();
  });

  it("changed → trimmed updateTable", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, "name", " Friends ")).toEqual({ type: "updateTable", id: "t1", name: "Friends" });
  });

  it('"" on a named table → updateTable { name: "" }', () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, "name", "")).toEqual({ type: "updateTable", id: "t1", name: "" });
  });

  it("blank on an unnamed table → null", () => {
    const table = round("t1", 0, 0, 1);
    expect(fieldAction(docWith([table]), table, "name", "  ")).toBeNull();
  });
});

describe("fieldAction: new guest", () => {
  it("a name → addGuest with a fresh id and no note key", () => {
    const { doc, table } = setup();
    const result = fieldAction(doc, table, "newGuest", "  Jovan ");
    expect(result).toMatchObject({ type: "addGuest", tableId: "t1", guest: { name: "Jovan" } });
    const guest = (result as Extract<Action, { type: "addGuest" }>).guest;
    expect(typeof guest.id).toBe("string");
    expect(guest.id).not.toBe("");
    expect(guest).not.toHaveProperty("note");
  });

  it("blank → null", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, "newGuest", "   ")).toBeNull();
  });
});

describe("fieldAction: guest fields", () => {
  it("blank name → nameRequired", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, { guestId: "g1", part: "name" }, "  ")).toEqual({ error: "sheet.nameRequired" });
  });

  it("unchanged name → null", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, { guestId: "g1", part: "name" }, " Ana ")).toBeNull();
  });

  it("changed name → editGuest { name }", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, { guestId: "g1", part: "name" }, "Ana M")).toEqual({
      type: "editGuest",
      tableId: "t1",
      guestId: "g1",
      name: "Ana M",
    });
  });

  it("changed note → editGuest { note }; unchanged → null; cleared → note ''", () => {
    const { doc, table } = setup();
    const field = { guestId: "g2", part: "note" } as const;
    expect(fieldAction(doc, table, field, "vegan")).toEqual({
      type: "editGuest",
      tableId: "t1",
      guestId: "g2",
      note: "vegan",
    });
    expect(fieldAction(doc, table, field, "vegetarian ")).toBeNull();
    expect(fieldAction(doc, table, field, "")).toMatchObject({ type: "editGuest", note: "" });
    expect(fieldAction(doc, table, { guestId: "g1", part: "note" }, "")).toBeNull();
  });

  it("a guest that no longer exists → null", () => {
    const { doc, table } = setup();
    expect(fieldAction(doc, table, { guestId: "gone", part: "name" }, "X")).toBeNull();
  });
});

describe("flushActions", () => {
  it("returns the add (with an id), table and guest changes in order", () => {
    const { doc, table } = setup();
    const drafts: Drafts = {
      newGuest: "Petar",
      number: "5",
      name: "Friends",
      guests: { g1: { name: "Ana M" }, g2: { note: "vegan" } },
    };
    const actions = flushActions(doc, table, drafts);
    expect(actions.map((a) => a.type)).toEqual(["addGuest", "updateTable", "updateTable", "editGuest", "editGuest"]);
    expect(actions[0]).toMatchObject({ type: "addGuest", guest: { name: "Petar" } });
    expect(actions[1]).toEqual({ type: "updateTable", id: "t1", number: 5 });
    expect(actions[2]).toEqual({ type: "updateTable", id: "t1", name: "Friends" });
    expect(actions[3]).toMatchObject({ guestId: "g1", name: "Ana M" });
    expect(actions[4]).toMatchObject({ guestId: "g2", note: "vegan" });
  });

  it("skips invalid and unchanged fields", () => {
    const { doc, table } = setup();
    const drafts: Drafts = {
      newGuest: "  ",
      number: "2",
      name: "Family",
      guests: { g1: { name: "" }, g2: { name: "Marko", note: "vegetarian" }, gone: { name: "X" } },
    };
    expect(flushActions(doc, table, drafts)).toEqual([]);
  });

  it("returns nothing for empty drafts", () => {
    const { doc, table } = setup();
    expect(flushActions(doc, table, EMPTY_DRAFTS)).toEqual([]);
  });
});

describe("draft helpers", () => {
  it("set, read and drop drafts without mutating", () => {
    const a = setDraft(EMPTY_DRAFTS, "number", "4");
    const b = setDraft(a, { guestId: "g1", part: "note" }, "vegan");
    const c = setDraft(b, { guestId: "g1", part: "name" }, "Ana");
    expect(EMPTY_DRAFTS).toEqual({ guests: {} });
    expect(readDraft(c, "number")).toBe("4");
    expect(readDraft(c, { guestId: "g1", part: "note" })).toBe("vegan");
    expect(readDraft(c, "name")).toBeUndefined();

    const d = dropDraft(c, { guestId: "g1", part: "note" });
    expect(readDraft(d, { guestId: "g1", part: "note" })).toBeUndefined();
    expect(readDraft(d, { guestId: "g1", part: "name" })).toBe("Ana");
    expect(dropDraft(dropDraft(d, { guestId: "g1", part: "name" }), "number")).toEqual({ guests: {} });
  });
});

describe("rejectionKey / isFieldError", () => {
  it("guest limit → maxGuests, anything else → saveFailed", () => {
    const full: Table = {
      ...round("t1", 0, 0, 1),
      guests: Array.from({ length: 50 }, (_, i) => ({ id: `g${i}`, name: `G${i}` })),
    };
    const doc = docWith([full]);
    expect(rejectionKey(doc, { type: "addGuest", tableId: "t1", guest: { id: "x", name: "X" } })).toBe(
      "sheet.maxGuests",
    );
    expect(rejectionKey(doc, { type: "updateTable", id: "t1", number: 2 })).toBe("sheet.saveFailed");
  });

  it("tells errors from actions", () => {
    expect(isFieldError({ error: "sheet.numberInvalid" })).toBe(true);
    expect(isFieldError({ type: "removeGuest", tableId: "t", guestId: "g" })).toBe(false);
    expect(isFieldError(null)).toBe(false);
  });
});
