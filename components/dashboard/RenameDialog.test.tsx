import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renamePattern } from "@/app/patterns/actions";
import { DeleteDialog } from "./DeleteDialog";
import { NewPatternBar } from "./NewPatternBar";
import { RenameDialog } from "./RenameDialog";

vi.mock("@/app/patterns/actions", () => ({
  renamePattern: vi.fn(async () => ({ ok: true })),
  createPattern: vi.fn(async () => ({ ok: true })),
  deletePattern: vi.fn(async () => ({ ok: true })),
}));

const ID = "3f1c2b8e-7d4a-4c1e-9b2f-0a6d5e4c3b21";

function openDialog() {
  render(<RenameDialog id={ID} title="My venue" />);
  fireEvent.click(screen.getByRole("button", { name: "Rename" }));
  return screen.getByRole("textbox", { name: "Name" });
}

describe("RenameDialog", () => {
  beforeEach(() => {
    vi.mocked(renamePattern).mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("prefills the current title", () => {
    expect(openDialog()).toHaveValue("My venue");
  });

  it("shows an inline error for a blank name and does not call the action", async () => {
    const input = openDialog();
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Please type a name.")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveValue("   ");
    expect(renamePattern).not.toHaveBeenCalled();
  });

  it("calls the action with the id and the trimmed title", async () => {
    const input = openDialog();
    fireEvent.change(input, { target: { value: "  Birthday  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(renamePattern).toHaveBeenCalledTimes(1));
    const formData = vi.mocked(renamePattern).mock.calls[0][1];
    expect(formData.get("title")).toBe("Birthday");
    expect(formData.get("id")).toBe(ID);
  });

  it("passes the trimmed new title to onRenamed after a successful rename", async () => {
    const onRenamed = vi.fn();
    render(<RenameDialog id={ID} title="My venue" onRenamed={onRenamed} />);
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "  Birthday  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onRenamed).toHaveBeenCalledExactlyOnceWith("Birthday"));
  });

  it("shows an icon next to the label on every dialog button", () => {
    openDialog();
    for (const name of ["Cancel", "Save"]) {
      const button = screen.getByRole("button", { name });
      expect(button.querySelector("svg"), name).not.toBeNull();
    }
  });

  it("shows an icon on Cancel and Create in the new pattern dialog", () => {
    render(<NewPatternBar />);
    fireEvent.click(screen.getByRole("button", { name: "New pattern" }));
    for (const name of ["Cancel", "Create"]) {
      const button = screen.getByRole("button", { name });
      expect(button.querySelector("svg"), name).not.toBeNull();
    }
  });

  it("shows an icon on Cancel and Delete in the delete dialog", () => {
    render(<DeleteDialog id={ID} title="My venue" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("alertdialog");
    for (const name of ["Cancel", "Delete"]) {
      const button = within(dialog).getByRole("button", { name });
      expect(button.querySelector("svg"), name).not.toBeNull();
    }
  });

  it("lets a long title without spaces wrap in the delete dialog", () => {
    const longTitle = "x".repeat(80);
    render(<DeleteDialog id={ID} title={longTitle} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    const text = within(screen.getByRole("alertdialog")).getByText(longTitle, { exact: false });
    expect(text).toHaveClass("wrap-anywhere");
  });
});
