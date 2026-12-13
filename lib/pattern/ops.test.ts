import { describe, expect, it } from "vitest";
import { area, deepFreeze, docWith, rect, round, wall } from "./fixtures.test-utils";
import { type Action, createObject, editorReducer } from "./ops";
import type { PatternDoc, RectTable } from "./schema";

const tableWithGuests = (n: number) => ({
  ...round("t", 0, 0, 1),
  guests: Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `G${i}` })),
});

function base(): PatternDoc {
  return deepFreeze(
    docWith([
      rect("r", 100, 100, 1),
      round("c", 400, 100, 2),
      wall("w", 100, 400),
      area("a", 600, 300),
      { ...rect("g", 700, 50, 3), name: "Family", guests: [{ id: "x1", name: "Ana", note: "veg" }] },
    ]),
  );
}

function find<T>(doc: PatternDoc, id: string): T {
  return doc.objects.find((o) => o.id === id) as T;
}

describe("editorReducer: illegal actions return the same reference", () => {
  const cases: [string, Action, PatternDoc?][] = [
    ["a move into a collision", { type: "move", id: "r", x: 380, y: 100 }],
    ["a move out of the room", { type: "move", id: "r", x: 900, y: 100 }],
    ["a move with a non-finite coordinate", { type: "move", id: "r", x: Number.NaN, y: 100 }],
    ["a rotate that would leave the room", { type: "rotate90", id: "w" }, docWith([wall("w", 0, 0)])],
    ["a rotate into a collision", { type: "rotate90", id: "r" }, docWith([rect("r", 100, 100, 1), area("a", 100, 30, false, 160, 50)])],
    ["a rotate of a round table", { type: "rotate90", id: "c" }],
    ["a wall resized on its thick side", { type: "resize", id: "w", x: 100, y: 400, w: 200, h: 30 }],
    ["a wall resized below its min length", { type: "resize", id: "w", x: 100, y: 400, w: 39, h: 16 }],
    ["a table resized below the minimum", { type: "resize", id: "r", x: 100, y: 100, w: 39, h: 60 }],
    ["an area resized below the minimum", { type: "resize", id: "a", x: 600, y: 300, w: 160, h: 39 }],
    ["a resize into a collision", { type: "resize", id: "r", x: 100, y: 100, w: 400, h: 60 }],
    ["resizeRoom smaller than an object", { type: "resizeRoom", w: 800, h: 500 }],
    ["resizeRoom below the minimum", { type: "resizeRoom", w: 299, h: 600 }, docWith([])],
    ["resizeRoom above the maximum", { type: "resizeRoom", w: 1000, h: 4001 }, docWith([])],
    ["a duplicate table number", { type: "updateTable", id: "r", number: 2 }],
    ["table number 0", { type: "updateTable", id: "r", number: 0 }],
    ["table number 1.5", { type: "updateTable", id: "r", number: 1.5 }],
    ["a table name over 40 chars", { type: "updateTable", id: "r", name: "x".repeat(41) }],
    ["updateTable on a wall", { type: "updateTable", id: "w", number: 9 }],
    ["a blank area label", { type: "updateArea", id: "a", label: "   " }],
    ["an area label over 40 chars", { type: "updateArea", id: "a", label: "x".repeat(41) }],
    ["updateArea on a table", { type: "updateArea", id: "r", label: "Band" }],
    ["addGuest with a blank name", { type: "addGuest", tableId: "r", guest: { id: "n", name: "  " } }],
    ["addGuest with a name over 80", { type: "addGuest", tableId: "r", guest: { id: "n", name: "x".repeat(81) } }],
    ["addGuest with a note over 200", { type: "addGuest", tableId: "r", guest: { id: "n", name: "A", note: "x".repeat(201) } }],
    ["addGuest with a duplicate guest id", { type: "addGuest", tableId: "g", guest: { id: "x1", name: "B" } }],
    ["the 51st guest", { type: "addGuest", tableId: "t", guest: { id: "n", name: "A" } }, docWith([tableWithGuests(50)])],
    ["editGuest with a blank name", { type: "editGuest", tableId: "g", guestId: "x1", name: " " }],
    ["editGuest with a note over 200", { type: "editGuest", tableId: "g", guestId: "x1", note: "x".repeat(201) }],
    ["editGuest on an unknown guest", { type: "editGuest", tableId: "g", guestId: "nope", name: "B" }],
    ["removeGuest on an unknown guest", { type: "removeGuest", tableId: "g", guestId: "nope" }],
    ["the 301st object", { type: "add", obj: wall("new", 0, 0) }, docWith(Array.from({ length: 300 }, (_, i) => wall(`w${i}`, 0, 0)))],
    ["add with a duplicate id", { type: "add", obj: wall("r", 0, 0) }],
    ["add with a duplicate table number", { type: "add", obj: round("new", 0, 300, 1) }],
    ["add into a collision", { type: "add", obj: round("new", 110, 100, 9) }],
    ["add of a round table with w ≠ h", { type: "add", obj: { ...round("new", 0, 300, 9), h: 90 } }],
    ["add of an undersized table", { type: "add", obj: round("new", 0, 300, 9, 30) }],
    ["add with a blank area label", { type: "add", obj: { ...area("new", 0, 600 - 100), label: " " } }],
    ["an unknown id (move)", { type: "move", id: "nope", x: 0, y: 0 }],
    ["an unknown id (resize)", { type: "resize", id: "nope", x: 0, y: 0, w: 80, h: 80 }],
    ["an unknown id (rotate90)", { type: "rotate90", id: "nope" }],
    ["an unknown id (delete)", { type: "delete", id: "nope" }],
    ["an unknown id (updateTable)", { type: "updateTable", id: "nope", name: "A" }],
    ["an unknown id (updateArea)", { type: "updateArea", id: "nope", noSpace: true }],
    ["an unknown id (addGuest)", { type: "addGuest", tableId: "nope", guest: { id: "n", name: "A" } }],
    ["an unknown id (editGuest)", { type: "editGuest", tableId: "nope", guestId: "x1", name: "A" }],
    ["an unknown id (removeGuest)", { type: "removeGuest", tableId: "nope", guestId: "x1" }],
  ];

  it.each(cases)("%s", (_name, action, doc) => {
    const input = deepFreeze(doc ?? base());
    expect(editorReducer(input, action)).toBe(input);
  });
});

describe("editorReducer: legal actions", () => {
  it("rotate90 of a rect 120×60 at (100,100) → 60×120 at (130,70)", () => {
    const next = editorReducer(base(), { type: "rotate90", id: "r" });
    expect(find(next, "r")).toMatchObject({ x: 130, y: 70, w: 60, h: 120 });
  });

  it("rotate90 of a wall keeps it 16 thick", () => {
    const next = editorReducer(base(), { type: "rotate90", id: "w" });
    expect(find(next, "w")).toMatchObject({ x: 192, y: 308, w: 16, h: 200 });
  });

  it("a round resize with w ≠ h is coerced to a square", () => {
    const next = editorReducer(base(), { type: "resize", id: "c", x: 400, y: 100, w: 120, h: 90 });
    expect(find(next, "c")).toMatchObject({ x: 400, y: 100, w: 120, h: 120 });
  });

  it("a wall resize along its length is allowed", () => {
    const next = editorReducer(base(), { type: "resize", id: "w", x: 50, y: 400, w: 300.4, h: 16 });
    expect(find(next, "w")).toMatchObject({ x: 50, y: 400, w: 300, h: 16 });
  });

  it("a fractional move is rounded", () => {
    const next = editorReducer(base(), { type: "move", id: "r", x: 120.6, y: 99.4 });
    expect(find(next, "r")).toMatchObject({ x: 121, y: 99 });
  });

  it("a move to the same spot returns the same reference", () => {
    const doc = base();
    expect(editorReducer(doc, { type: "move", id: "r", x: 100.2, y: 100 })).toBe(doc);
  });

  it("add appends a valid object, rounding and trimming it", () => {
    const next = editorReducer(base(), {
      type: "add",
      obj: { ...area("new", 0.4, 500), label: "  Band  " },
    });
    expect(next.objects).toHaveLength(6);
    expect(find(next, "new")).toEqual({ ...area("new", 0, 500), label: "Band" });
  });

  it("add strips a blank table name and blank guest notes", () => {
    const next = editorReducer(base(), {
      type: "add",
      obj: { ...round("new", 0, 300, 9), name: "  ", guests: [{ id: "q", name: " Ana ", note: " " }] },
    });
    expect(find(next, "new")).toEqual({ ...round("new", 0, 300, 9), guests: [{ id: "q", name: "Ana" }] });
  });

  it("delete removes the object", () => {
    const next = editorReducer(base(), { type: "delete", id: "a" });
    expect(next.objects.map((o) => o.id)).toEqual(["r", "c", "w", "g"]);
  });

  it("updateTable sets a free number and a trimmed name", () => {
    const next = editorReducer(base(), { type: "updateTable", id: "r", number: 7, name: "  Friends " });
    expect(find(next, "r")).toMatchObject({ number: 7, name: "Friends" });
  });

  it("updateTable keeps its own number", () => {
    const next = editorReducer(base(), { type: "updateTable", id: "r", number: 1, name: "Kids" });
    expect(find(next, "r")).toMatchObject({ number: 1, name: "Kids" });
  });

  it("a blank table name removes the key", () => {
    const next = editorReducer(base(), { type: "updateTable", id: "g", name: "   " });
    expect(find<RectTable>(next, "g")).not.toHaveProperty("name");
  });

  it("updateArea sets a trimmed label and noSpace", () => {
    const next = editorReducer(base(), { type: "updateArea", id: "a", label: " Band ", noSpace: true });
    expect(find(next, "a")).toMatchObject({ label: "Band", noSpace: true });
  });

  it("addGuest appends a trimmed guest", () => {
    const next = editorReducer(base(), {
      type: "addGuest",
      tableId: "g",
      guest: { id: "x2", name: "  Marko ", note: " no nuts " },
    });
    expect(find<RectTable>(next, "g").guests).toEqual([
      { id: "x1", name: "Ana", note: "veg" },
      { id: "x2", name: "Marko", note: "no nuts" },
    ]);
  });

  it("addGuest with a blank note drops the key", () => {
    const next = editorReducer(base(), { type: "addGuest", tableId: "r", guest: { id: "n", name: "Jovan", note: "  " } });
    expect(find<RectTable>(next, "r").guests).toEqual([{ id: "n", name: "Jovan" }]);
  });

  it("the 50th guest is accepted", () => {
    const next = editorReducer(docWith([tableWithGuests(49)]), {
      type: "addGuest",
      tableId: "t",
      guest: { id: "n", name: "A" },
    });
    expect(find<RectTable>(next, "t").guests).toHaveLength(50);
  });

  it("editGuest trims the name and note", () => {
    const next = editorReducer(base(), { type: "editGuest", tableId: "g", guestId: "x1", name: " Ana M ", note: " vegan " });
    expect(find<RectTable>(next, "g").guests).toEqual([{ id: "x1", name: "Ana M", note: "vegan" }]);
  });

  it("editGuest with a blank note removes the key", () => {
    const next = editorReducer(base(), { type: "editGuest", tableId: "g", guestId: "x1", note: "  " });
    expect(find<RectTable>(next, "g").guests).toEqual([{ id: "x1", name: "Ana" }]);
  });

  it("removeGuest removes the guest", () => {
    const next = editorReducer(base(), { type: "removeGuest", tableId: "g", guestId: "x1" });
    expect(find<RectTable>(next, "g").guests).toEqual([]);
  });

  it("resizeRoom grows the room (rounded) and keeps objects in place", () => {
    const doc = base();
    const next = editorReducer(doc, { type: "resizeRoom", w: 1200.4, h: 800 });
    expect(next.room).toEqual({ w: 1200, h: 800 });
    expect(next.objects).toBe(doc.objects);
  });

  it("resizeRoom may shrink down to the objects' extent", () => {
    const next = editorReducer(docWith([rect("r", 100, 100, 1)]), { type: "resizeRoom", w: 300, h: 200 });
    expect(next.room).toEqual({ w: 300, h: 200 });
  });

  it("never mutates the input doc (deep-frozen fixture)", () => {
    const doc = base();
    const snapshot = JSON.stringify(doc);
    const actions: Action[] = [
      { type: "move", id: "r", x: 110, y: 110 },
      { type: "resize", id: "c", x: 400, y: 100, w: 100, h: 100 },
      { type: "rotate90", id: "r" },
      { type: "delete", id: "a" },
      { type: "updateTable", id: "g", name: "" },
      { type: "updateArea", id: "a", noSpace: true },
      { type: "addGuest", tableId: "g", guest: { id: "z", name: "Z" } },
      { type: "editGuest", tableId: "g", guestId: "x1", note: "" },
      { type: "removeGuest", tableId: "g", guestId: "x1" },
      { type: "resizeRoom", w: 2000, h: 2000 },
      { type: "add", obj: wall("nw", 0, 0) },
    ];
    for (const action of actions) {
      expect(editorReducer(doc, action)).not.toBe(doc);
    }
    expect(JSON.stringify(doc)).toBe(snapshot);
  });
});

describe("createObject()", () => {
  it("numbers the first round table 1 and centres it at near", () => {
    const obj = createObject("round", { x: 500, y: 300 }, docWith([]));
    expect(obj).toMatchObject({ kind: "round", x: 460, y: 260, w: 80, h: 80, number: 1, guests: [] });
    expect(obj?.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("gives a rect table the next number and default size", () => {
    const obj = createObject("rect", { x: 500, y: 300 }, docWith([round("a", 0, 0, 4)]));
    expect(obj).toMatchObject({ kind: "rect", w: 120, h: 60, number: 5 });
  });

  it("creates a horizontal 200×16 wall", () => {
    expect(createObject("wall", { x: 500, y: 300 }, docWith([]))).toMatchObject({ kind: "wall", w: 200, h: 16 });
  });

  it("creates an area labelled 'Area' with noSpace false", () => {
    const obj = createObject("area", { x: 500, y: 300 }, docWith([]));
    expect(obj).toMatchObject({ kind: "area", w: 160, h: 100, label: "Area", noSpace: false });
  });

  it("returns null when the room is full", () => {
    const doc = docWith([area("full", 0, 0, true, 300, 200)], 300, 200);
    expect(createObject("round", { x: 150, y: 100 }, doc)).toBeNull();
  });

  it("produces an object the reducer accepts", () => {
    const doc = docWith([]);
    const obj = createObject("rect", { x: 10, y: 10 }, doc);
    expect(obj).not.toBeNull();
    expect(editorReducer(doc, { type: "add", obj: obj! }).objects).toHaveLength(1);
  });
});
