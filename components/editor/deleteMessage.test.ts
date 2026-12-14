import { describe, expect, it } from "vitest";
import type { Area, RoundTable, Wall } from "@/lib/pattern/schema";
import { deleteMessage } from "./deleteMessage";

const table: RoundTable = { id: "t1", kind: "round", x: 0, y: 0, w: 80, h: 80, number: 3, guests: [] };

function guests(n: number) {
  return Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `Guest ${i}` }));
}

describe("deleteMessage", () => {
  it("a table without guests", () => {
    expect(deleteMessage(table)).toEqual({ title: "Delete table 3?" });
  });

  it("a table with 1 guest", () => {
    expect(deleteMessage({ ...table, guests: guests(1) })).toEqual({
      title: "Delete table 3?",
      description: "Its 1 guest will be removed too.",
    });
  });

  it("a table with 4 guests", () => {
    expect(deleteMessage({ ...table, guests: guests(4) })).toEqual({
      title: "Delete table 3?",
      description: "Its 4 guests will be removed too.",
    });
  });

  it("a table with a name", () => {
    expect(deleteMessage({ ...table, name: "Family" })).toEqual({ title: "Delete table 3 · Family?" });
  });

  it("a wall", () => {
    const wall: Wall = { id: "w1", kind: "wall", x: 0, y: 0, w: 200, h: 16 };
    expect(deleteMessage(wall)).toEqual({ title: "Delete this wall?" });
  });

  it("an area with its label", () => {
    const area: Area = { id: "a1", kind: "area", x: 0, y: 0, w: 160, h: 100, label: "Band", noSpace: true };
    expect(deleteMessage(area)).toEqual({ title: "Delete area “Band”?" });
  });
});
