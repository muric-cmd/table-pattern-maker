import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Area } from "@/lib/pattern/schema";
import { AreaDialog } from "./AreaDialog";

const area: Area = { id: "a1", kind: "area", x: 0, y: 0, w: 160, h: 100, label: "Area", noSpace: false };

function open(onSave: (action: unknown) => boolean, onOpenChange = vi.fn()) {
  render(<AreaDialog area={area} open onOpenChange={onOpenChange} onSave={onSave} />);
  return { input: screen.getByRole("textbox", { name: "Label" }), onOpenChange };
}

describe("AreaDialog", () => {
  afterEach(() => {
    cleanup();
  });

  it("prefills the label and the NO SPACE state", () => {
    const { input } = open(vi.fn(() => true));
    expect(input).toHaveValue("Area");
    expect(screen.getByRole("checkbox", { name: "NO SPACE (nothing can go here)" })).not.toBeChecked();
  });

  it("Save with a new label + NO SPACE dispatches one updateArea with both fields", () => {
    const onSave = vi.fn(() => true);
    const { input, onOpenChange } = open(onSave);
    fireEvent.change(input, { target: { value: "Band" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "NO SPACE (nothing can go here)" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ type: "updateArea", id: "a1", label: "Band", noSpace: true });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("a blank label shows the inline error and does not dispatch", () => {
    const onSave = vi.fn(() => true);
    const { input } = open(onSave);
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Please type a label.")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("a rejected save keeps the dialog open", () => {
    const onSave = vi.fn(() => false);
    const { input, onOpenChange } = open(onSave);
    fireEvent.click(screen.getByRole("checkbox", { name: "NO SPACE (nothing can go here)" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(input).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Edit area" })).toBeInTheDocument();
  });

  it("shows an icon on Cancel and Save", () => {
    open(vi.fn(() => true));
    for (const name of ["Cancel", "Save"]) {
      expect(screen.getByRole("button", { name }).querySelector("svg"), name).not.toBeNull();
    }
  });
});
