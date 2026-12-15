import { renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { docWith, round } from "@/lib/pattern/fixtures.test-utils";
import type { Action } from "@/lib/pattern/ops";
import type { PatternDoc, Table } from "@/lib/pattern/schema";
import { useCommit } from "./useCommit";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

function guestsOf(doc: PatternDoc): string[] {
  return (doc.objects[0] as Table).guests.map((g) => g.name);
}

function addGuest(id: string, name: string): Action {
  return { type: "addGuest", tableId: "t1", guest: { id, name } };
}

describe("useCommit", () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
  });

  it("commitMany applies two addGuests in order and calls onChange once", () => {
    const onChange = vi.fn();
    const doc = docWith([round("t1", 0, 0, 1)]);
    const { result } = renderHook(() => useCommit(doc, onChange));

    const accepted = result.current.commitMany([addGuest("g1", "Ana"), addGuest("g2", "Marko")]);

    expect(accepted).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(guestsOf(onChange.mock.calls[0][0] as PatternDoc)).toEqual(["Ana", "Marko"]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("commitMany skips a rejected action in the middle with one toast and applies the rest", () => {
    const onChange = vi.fn();
    const doc = docWith([round("t1", 0, 0, 1), round("t2", 200, 0, 2)]);
    const { result } = renderHook(() => useCommit(doc, onChange));

    const accepted = result.current.commitMany(
      [addGuest("g1", "Ana"), { type: "updateTable", id: "t1", number: 2 }, addGuest("g2", "Marko")],
      () => "sheet.saveFailed",
    );

    expect(accepted).toBe(false);
    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as PatternDoc;
    expect(guestsOf(next)).toEqual(["Ana", "Marko"]);
    expect((next.objects[0] as Table).number).toBe(1);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Couldn't save that");
  });

  it("commitMany with nothing accepted does not call onChange", () => {
    const onChange = vi.fn();
    const doc = docWith([round("t1", 0, 0, 1)]);
    const { result } = renderHook(() => useCommit(doc, onChange));

    expect(result.current.commitMany([])).toBe(true);
    expect(result.current.commitMany([{ type: "removeGuest", tableId: "t1", guestId: "nope" }])).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("No room there");
  });

  it("commit still runs one action and reports rejection", () => {
    const onChange = vi.fn();
    const doc = docWith([round("t1", 0, 0, 1)]);
    const { result } = renderHook(() => useCommit(doc, onChange));

    expect(result.current.commit(addGuest("g1", "Ana"))).toBe(true);
    expect(result.current.commit({ type: "delete", id: "nope" }, "sheet.saveFailed")).toBe(false);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Couldn't save that");
  });
});
