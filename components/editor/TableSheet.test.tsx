import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { docWith, round } from "@/lib/pattern/fixtures.test-utils";
import type { Action } from "@/lib/pattern/ops";
import { isTable, type PatternDoc, type Table } from "@/lib/pattern/schema";
import { TableSheet } from "./TableSheet";
import { useCommit } from "./useCommit";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const spies = { commit: vi.fn(), commitMany: vi.fn(), onClose: vi.fn() };

function Harness({ initial, tableId = "t1" }: { initial: PatternDoc; tableId?: string }) {
  const [doc, setDoc] = useState(initial);
  const [open, setOpen] = useState(true);
  const { commit, commitMany } = useCommit(doc, setDoc);
  const table = doc.objects.find((o) => o.id === tableId);
  return (
    <>
      <pre data-testid="doc">{JSON.stringify(doc)}</pre>
      <TableSheet
        doc={doc}
        table={table && isTable(table) ? table : null}
        open={open}
        onClose={() => {
          spies.onClose();
          setOpen(false);
        }}
        commit={(action, rejection) => {
          spies.commit(action, rejection);
          return commit(action, rejection);
        }}
        commitMany={(actions, rejection) => {
          spies.commitMany(actions, rejection);
          return commitMany(actions, rejection);
        }}
      />
    </>
  );
}

function savedDoc(): PatternDoc {
  return JSON.parse(screen.getByTestId("doc").textContent ?? "{}") as PatternDoc;
}

function savedTable(id = "t1"): Table {
  return savedDoc().objects.find((o) => o.id === id) as Table;
}

function addField(): HTMLInputElement {
  return screen.getByPlaceholderText("Type a name");
}

function dispatched(): Action[] {
  return spies.commit.mock.calls.map((call) => call[0] as Action);
}

function withGuests(n: number, extra: Partial<Table> = {}): Table {
  return {
    ...round("t1", 0, 0, 3),
    guests: Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `Guest ${i}` })),
    ...extra,
  };
}

describe("TableSheet", () => {
  beforeEach(() => {
    spies.commit.mockClear();
    spies.commitMany.mockClear();
    spies.onClose.mockClear();
    vi.mocked(toast.error).mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("Enter adds the typed guest, clears the field and keeps the focus in it", async () => {
    render(<Harness initial={docWith([round("t1", 0, 0, 1)])} />);
    const input = addField();
    await waitFor(() => expect(input).toHaveFocus());

    fireEvent.change(input, { target: { value: "Ana" } });
    fireEvent.submit(input.form as HTMLFormElement);

    expect(dispatched()).toHaveLength(1);
    const action = dispatched()[0];
    expect(action).toMatchObject({ type: "addGuest", tableId: "t1", guest: { name: "Ana" } });
    const guest = (action as Extract<Action, { type: "addGuest" }>).guest;
    expect(typeof guest.id).toBe("string");
    expect(guest).not.toHaveProperty("note");
    expect(addField()).toHaveValue("");
    expect(addField()).toHaveFocus();
    expect(savedTable().guests.map((g) => g.name)).toEqual(["Ana"]);
  });

  it("the Add button does the same", () => {
    render(<Harness initial={docWith([round("t1", 0, 0, 1)])} />);
    fireEvent.change(addField(), { target: { value: "Marko" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(dispatched()).toHaveLength(1);
    expect(savedTable().guests.map((g) => g.name)).toEqual(["Marko"]);
    expect(addField()).toHaveValue("");
  });

  it("a blank Enter dispatches nothing and shows no toast", () => {
    render(<Harness initial={docWith([round("t1", 0, 0, 1)])} />);
    fireEvent.change(addField(), { target: { value: "   " } });
    fireEvent.submit(addField().form as HTMLFormElement);
    expect(spies.commit).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("focuses the add field on open for an empty table", async () => {
    render(<Harness initial={docWith([round("t1", 0, 0, 1)])} />);
    await waitFor(() => expect(addField()).toHaveFocus());
    expect(screen.getByText("No guests yet. Type a name below.")).toBeInTheDocument();
  });

  it("focuses Done on open for a table with guests", async () => {
    render(<Harness initial={docWith([withGuests(2)])} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Done" })).toHaveFocus());
  });

  it("a taken number shows the inline error, keeps the typed value and dispatches nothing; fixing it saves", () => {
    render(<Harness initial={docWith([round("t1", 0, 0, 1), round("t2", 200, 0, 2)])} />);
    const number = screen.getByRole("textbox", { name: "Number" });

    fireEvent.change(number, { target: { value: "2" } });
    fireEvent.blur(number);
    const error = screen.getByText("Number 2 is already used");
    expect(error).toBeVisible();
    expect(error.closest("[id]")?.querySelector("svg")).not.toBeNull();
    expect(number).toHaveValue("2");
    expect(number).toHaveAttribute("aria-invalid", "true");
    expect(number.getAttribute("aria-describedby")).toBe(error.closest("[id]")?.id);
    expect(spies.commit).not.toHaveBeenCalled();

    fireEvent.change(number, { target: { value: "7" } });
    fireEvent.blur(number);
    expect(dispatched()).toEqual([{ type: "updateTable", id: "t1", number: 7 }]);
    expect(screen.queryByText("Number 2 is already used")).toBeNull();
    expect(number).not.toHaveAttribute("aria-invalid");
    expect(savedTable().number).toBe(7);
  });

  it("an invalid number shows its own message", () => {
    render(<Harness initial={docWith([round("t1", 0, 0, 1)])} />);
    const number = screen.getByRole("textbox", { name: "Number" });
    fireEvent.change(number, { target: { value: "0" } });
    fireEvent.keyDown(number, { key: "Enter" });
    fireEvent.blur(number);
    expect(screen.getByText("Use a whole number from 1 to 9999")).toBeInTheDocument();
    expect(spies.commit).not.toHaveBeenCalled();
  });

  it("an unchanged table name dispatches nothing on blur; a changed one is saved", () => {
    render(<Harness initial={docWith([{ ...round("t1", 0, 0, 1), name: "Family" }])} />);
    const name = screen.getByRole("textbox", { name: "Name (optional)" });
    fireEvent.blur(name);
    fireEvent.change(name, { target: { value: " Family " } });
    fireEvent.blur(name);
    expect(spies.commit).not.toHaveBeenCalled();

    fireEvent.change(name, { target: { value: "Friends" } });
    fireEvent.blur(name);
    expect(dispatched()).toEqual([{ type: "updateTable", id: "t1", name: "Friends" }]);
  });

  it("at 50 guests the add field and Add are disabled and the limit is shown", () => {
    render(<Harness initial={docWith([withGuests(50)])} />);
    expect(addField()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
    expect(screen.getByText("Max 50 guests per table")).toBeInTheDocument();
  });

  it("closing commits the typed guest and the changed name in one commitMany", () => {
    render(<Harness initial={docWith([round("t1", 0, 0, 1)])} />);
    fireEvent.change(addField(), { target: { value: "Marko" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Name (optional)" }), { target: { value: "Family" } });

    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(spies.commitMany).toHaveBeenCalledTimes(1);
    const actions = spies.commitMany.mock.calls[0][0] as Action[];
    expect(actions.map((a) => a.type)).toEqual(["addGuest", "updateTable"]);
    expect(spies.commit).not.toHaveBeenCalled();
    expect(spies.onClose).toHaveBeenCalledTimes(1);
    expect(savedTable()).toMatchObject({ name: "Family", guests: [{ name: "Marko" }] });
  });

  it("closing drops a bad number", () => {
    render(<Harness initial={docWith([round("t1", 0, 0, 1), round("t2", 200, 0, 2)])} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Number" }), { target: { value: "2" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Name (optional)" }), { target: { value: "VIP" } });

    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    const actions = spies.commitMany.mock.calls[0][0] as Action[];
    expect(actions).toEqual([{ type: "updateTable", id: "t1", name: "VIP" }]);
    expect(savedTable()).toMatchObject({ number: 1, name: "VIP" });
  });

  it("Escape closes and flushes too", () => {
    render(<Harness initial={docWith([round("t1", 0, 0, 1)])} />);
    fireEvent.change(addField(), { target: { value: "Petar" } });
    fireEvent.keyDown(addField(), { key: "Escape" });
    expect(spies.commitMany).toHaveBeenCalledTimes(1);
    expect(savedTable().guests.map((g) => g.name)).toEqual(["Petar"]);
  });

  it("the title shows the saved values, not the drafts", () => {
    render(<Harness initial={docWith([{ ...round("t1", 0, 0, 3), name: "Family" }])} />);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAccessibleName("Table 3 · Family");
    fireEvent.change(screen.getByRole("textbox", { name: "Name (optional)" }), { target: { value: "Friends" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Number" }), { target: { value: "9" } });
    expect(screen.getByRole("heading", { name: "Table 3 · Family" })).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription("Edit the table and type in its guests.");
  });

  it("shows the guest count", () => {
    const { unmount } = render(<Harness initial={docWith([withGuests(0)])} />);
    expect(screen.getByText("No guests yet")).toBeInTheDocument();
    unmount();
    const second = render(<Harness initial={docWith([withGuests(1)])} />);
    expect(screen.getByText("1 guest")).toBeInTheDocument();
    second.unmount();
    render(<Harness initial={docWith([withGuests(4)])} />);
    expect(screen.getByText("4 guests")).toBeInTheDocument();
  });

  it("Remove moves focus to the next row's name, or to the add field after the last row", () => {
    render(<Harness initial={docWith([withGuests(2)])} />);
    const removes = screen.getAllByRole("button", { name: "Remove" });
    act(() => removes[0].click());
    expect(savedTable().guests.map((g) => g.name)).toEqual(["Guest 1"]);
    expect(screen.getByRole("textbox", { name: "Guest 1 name" })).toHaveFocus();

    act(() => screen.getByRole("button", { name: "Remove" }).click());
    expect(savedTable().guests).toEqual([]);
    expect(addField()).toHaveFocus();
  });
});
