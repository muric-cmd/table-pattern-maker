import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renamePattern } from "@/app/patterns/actions";
import { RenameDialog } from "./RenameDialog";

vi.mock("@/app/patterns/actions", () => ({
  renamePattern: vi.fn(async () => ({ ok: true })),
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
});
