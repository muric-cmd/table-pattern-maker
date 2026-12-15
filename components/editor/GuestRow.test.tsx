import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GuestDraft } from "@/lib/editor/sheetDrafts";
import { docWith, round } from "@/lib/pattern/fixtures.test-utils";
import type { Action } from "@/lib/pattern/ops";
import type { Guest, PatternDoc, Table } from "@/lib/pattern/schema";
import { GuestRow } from "./GuestRow";
import { useCommit } from "./useCommit";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const spies = { commit: vi.fn(), onRemoved: vi.fn() };

const ana: Guest = { id: "g1", name: "Ana" };
const marko: Guest = { id: "g2", name: "Marko", note: "vegetarian" };

function Harness({ guest }: { guest: Guest }) {
  const [doc, setDoc] = useState<PatternDoc>(() => docWith([{ ...round("t1", 0, 0, 1), guests: [ana, marko] }]));
  const [draft, setDraft] = useState<GuestDraft>({});
  const { commit } = useCommit(doc, setDoc);
  const table = doc.objects[0] as Table;
  const current = table.guests.find((g) => g.id === guest.id);
  return (
    <>
      <pre data-testid="doc">{JSON.stringify(doc)}</pre>
      <ol>
        {current && (
          <GuestRow
            sheet={{
              doc,
              table,
              commit: (action, rejection) => {
                spies.commit(action, rejection);
                return commit(action, rejection);
              },
              isClosing: () => false,
            }}
            guest={current}
            index={table.guests.indexOf(current) + 1}
            draft={draft}
            onDraft={(part, value) =>
              setDraft((d) => {
                const next = { ...d };
                if (value === undefined) delete next[part];
                else next[part] = value;
                return next;
              })
            }
            onRemoved={spies.onRemoved}
          />
        )}
      </ol>
      <button type="button">outside</button>
    </>
  );
}

function savedGuests(): Guest[] {
  const doc = JSON.parse(screen.getByTestId("doc").textContent ?? "{}") as PatternDoc;
  return (doc.objects[0] as Table).guests;
}

function nameInput(i = 1) {
  return screen.getByRole("textbox", { name: `Guest ${i} name` });
}

function queryNote(i = 1) {
  return screen.queryByRole("textbox", { name: `Guest ${i} note` });
}

describe("GuestRow", () => {
  beforeEach(() => {
    spies.commit.mockClear();
    spies.onRemoved.mockClear();
    vi.mocked(toast.error).mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows the note input only while focus is inside the row", () => {
    render(<Harness guest={ana} />);
    expect(queryNote()).toBeNull();

    fireEvent.focus(nameInput());
    const note = queryNote();
    expect(note).not.toBeNull();

    fireEvent.blur(nameInput(), { relatedTarget: note });
    fireEvent.focus(note as HTMLElement);
    expect(queryNote()).not.toBeNull();

    fireEvent.blur(note as HTMLElement, { relatedTarget: screen.getByRole("button", { name: "Remove" }) });
    expect(queryNote()).not.toBeNull();

    fireEvent.blur(screen.getByRole("button", { name: "Remove" }), {
      relatedTarget: screen.getByRole("button", { name: "outside" }),
    });
    expect(queryNote()).toBeNull();
    expect(spies.commit).not.toHaveBeenCalled();
  });

  it("focusing Remove alone does not open the note (the row would grow under the pointer)", () => {
    render(<Harness guest={ana} />);
    fireEvent.focus(screen.getByRole("button", { name: "Remove" }));
    expect(queryNote()).toBeNull();
  });

  it("always shows the note input when the guest has a note", () => {
    render(<Harness guest={marko} />);
    expect(queryNote(2)).toHaveValue("vegetarian");
  });

  it("editing the note and leaving it saves editGuest { note }", () => {
    render(<Harness guest={ana} />);
    fireEvent.focus(nameInput());
    const note = queryNote() as HTMLElement;
    fireEvent.change(note, { target: { value: "vegan" } });
    fireEvent.blur(note);
    expect(spies.commit).toHaveBeenCalledTimes(1);
    expect(spies.commit.mock.calls[0][0] as Action).toEqual({
      type: "editGuest",
      tableId: "t1",
      guestId: "g1",
      note: "vegan",
    });
    expect(savedGuests()[0]).toEqual({ id: "g1", name: "Ana", note: "vegan" });
  });

  it("Enter in the name saves it", () => {
    render(<Harness guest={ana} />);
    const input = nameInput();
    input.focus();
    fireEvent.change(input, { target: { value: "Ana M" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(spies.commit.mock.calls[0][0] as Action).toMatchObject({ type: "editGuest", name: "Ana M" });
    expect(input).not.toHaveFocus();
    expect(savedGuests()[0].name).toBe("Ana M");
  });

  it("clearing the name puts the saved name back with a toast and dispatches nothing", () => {
    render(<Harness guest={ana} />);
    fireEvent.change(nameInput(), { target: { value: "  " } });
    fireEvent.blur(nameInput());
    expect(nameInput()).toHaveValue("Ana");
    expect(toast.error).toHaveBeenCalledWith("A guest needs a name. Tap Remove to delete them.");
    expect(spies.commit).not.toHaveBeenCalled();
  });

  it("an unchanged name dispatches nothing", () => {
    render(<Harness guest={ana} />);
    fireEvent.blur(nameInput());
    expect(spies.commit).not.toHaveBeenCalled();
  });

  it("Remove dispatches removeGuest at once", () => {
    render(<Harness guest={ana} />);
    const remove = screen.getByRole("button", { name: "Remove" });
    expect(remove.querySelector("svg")).not.toBeNull();
    fireEvent.click(remove);
    expect(spies.commit.mock.calls[0][0] as Action).toEqual({ type: "removeGuest", tableId: "t1", guestId: "g1" });
    expect(savedGuests().map((g) => g.id)).toEqual(["g2"]);
    expect(spies.onRemoved).toHaveBeenCalledTimes(1);
  });
});
