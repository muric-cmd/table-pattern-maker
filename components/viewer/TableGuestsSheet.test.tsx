import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Guest, RoundTable } from "@/lib/pattern/schema";
import { TableGuestsSheet } from "./TableGuestsSheet";

function table(guests: Guest[], name?: string): RoundTable {
  return { id: "t3", kind: "round", x: 0, y: 0, w: 80, h: 80, number: 3, guests, ...(name ? { name } : {}) };
}

const FAMILY: Guest[] = [
  { id: "g1", name: "Ana", note: "vegetarian" },
  { id: "g2", name: "Marko" },
  { id: "g3", name: "Jovan" },
  { id: "g4", name: "Mila", note: "kids menu" },
];

describe("TableGuestsSheet", () => {
  afterEach(() => {
    cleanup();
  });

  it("titles the sheet by number, and by number and name when the table has one", () => {
    render(<TableGuestsSheet table={table([])} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Table 3" })).toBeInTheDocument();
    cleanup();
    render(<TableGuestsSheet table={table([], "Family")} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Table 3 · Family" })).toBeInTheDocument();
  });

  it("lists guests in entry order as an ordered list, with notes only where they exist", () => {
    render(<TableGuestsSheet table={table(FAMILY, "Family")} onClose={vi.fn()} />);
    const list = screen.getByRole("list");
    expect(list.tagName).toBe("OL");
    const items = within(list).getAllByRole("listitem");
    expect(items.map((item) => item.firstElementChild?.textContent)).toEqual(["Ana", "Marko", "Jovan", "Mila"]);
    expect(items[0]).toHaveTextContent("vegetarian");
    expect(items[1].textContent).toBe("Marko");
    expect(items[3]).toHaveTextContent("kids menu");
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it.each([
    [0, "No guests at this table yet."],
    [1, "1 guest"],
    [4, "4 guests"],
  ])("counts %i guests as %s", (n, text) => {
    render(<TableGuestsSheet table={table(FAMILY.slice(0, n))} onClose={vi.fn()} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("is closed without a table, and Close calls onClose", () => {
    const onClose = vi.fn();
    const { rerender } = render(<TableGuestsSheet table={null} onClose={onClose} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(<TableGuestsSheet table={table(FAMILY)} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });
});
