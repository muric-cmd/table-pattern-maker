import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ShareState } from "@/lib/pattern/share";
import { ShareButton } from "./ShareButton";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/app/patterns/[id]/share-actions", () => ({
  setSharing: vi.fn(),
  setShowNotes: vi.fn(),
  regenerateLink: vi.fn(),
}));

const ID = "3f1c2b8e-7d4a-4c1e-9b2f-0a6d5e4c3b21";
const SHARE: ShareState = { shareEnabled: false, shareToken: "Ab3-_xYz09KLmn-_PqRsT_uv", showNotes: false };
const WARNING = "Your latest changes aren't saved yet, so viewers won't see them.";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function setup(status: "saved" | "pending", flush: () => Promise<boolean>) {
  render(<ShareButton id={ID} title="Party" share={SHARE} onShareChange={vi.fn()} status={status} flush={flush} />);
  return screen.getByRole("button", { name: "Share" });
}

describe("ShareButton", () => {
  afterEach(() => {
    cleanup();
  });

  it("opens the sheet at once when everything is saved, without flushing", () => {
    const flush = vi.fn(async () => true);
    const button = setup("saved", flush);
    expect(button.querySelector("svg")).not.toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole("dialog", { name: "Share this venue" })).toBeInTheDocument();
    expect(flush).not.toHaveBeenCalled();
  });

  it.each([
    [true, false],
    [false, true],
  ])("with a pending save, flushes first (result %s → warning %s)", async (result, warning) => {
    const pending = deferred<boolean>();
    const flush = vi.fn(() => pending.promise);
    const button = setup("pending", flush);

    fireEvent.click(button);
    expect(flush).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
    expect(button.querySelector("svg.animate-spin")).not.toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();

    await act(async () => pending.resolve(result));
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Share this venue" })).toBeInTheDocument());
    expect(button).not.toBeDisabled();
    if (warning) expect(screen.getByText(WARNING)).toBeInTheDocument();
    else expect(screen.queryByText(WARNING)).toBeNull();
  });
});
