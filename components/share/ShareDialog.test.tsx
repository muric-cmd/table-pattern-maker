import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { regenerateLink, setSharing, setShowNotes, type ShareResult } from "@/app/patterns/[id]/share-actions";
import type { ShareState } from "@/lib/pattern/share";
import { ShareDialog } from "./ShareDialog";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/app/patterns/[id]/share-actions", () => ({
  setSharing: vi.fn(),
  setShowNotes: vi.fn(),
  regenerateLink: vi.fn(),
}));

const ID = "3f1c2b8e-7d4a-4c1e-9b2f-0a6d5e4c3b21";
const TOKEN = "Ab3-_xYz09KLmn-_PqRsT_uv";
const NEW_TOKEN = "Zz9-_yYz09KLmn-_PqRsT_ab";

const OFF: ShareState = { shareEnabled: false, shareToken: TOKEN, showNotes: false };
const ON: ShareState = { shareEnabled: true, shareToken: TOKEN, showNotes: false };

const FAILED = "Couldn't change sharing. Check your connection and try again.";

function url(token: string) {
  return `${window.location.origin}/v/${token}`;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function ok(state: ShareState): ShareResult {
  return { ok: true, state };
}

function Harness({ initial, unsaved = false }: { initial: ShareState; unsaved?: boolean }) {
  const [share, setShare] = useState(initial);
  return (
    <ShareDialog
      id={ID}
      title="Party"
      share={share}
      onShareChange={setShare}
      unsaved={unsaved}
      open
      onOpenChange={() => {}}
    />
  );
}

function linkSwitch() {
  return screen.getByRole("switch", { name: "Link sharing" });
}

function notesSwitch() {
  return screen.getByRole("switch", { name: "Show notes to viewers" });
}

function linkInput() {
  return screen.queryByRole("textbox", { name: "Link" }) as HTMLInputElement | null;
}

function toasted(message: string): boolean {
  const calls = [...vi.mocked(toast.success).mock.calls, ...vi.mocked(toast.error).mock.calls];
  return calls.some((call) => call[0] === message);
}

function setClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(writeText) }, configurable: true });
  return navigator.clipboard.writeText as ReturnType<typeof vi.fn>;
}

function confirmIn(dialogName: string, button: string) {
  const dialog = screen.getByRole("alertdialog", { name: dialogName });
  fireEvent.click(within(dialog).getByRole("button", { name: button }));
}

describe("ShareDialog", () => {
  beforeEach(() => {
    vi.mocked(setSharing).mockReset();
    vi.mocked(setShowNotes).mockReset();
    vi.mocked(regenerateLink).mockReset();
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
  });

  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(navigator, "share");
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("off: unchecked switch with its hint, and nothing else", () => {
    render(<Harness initial={OFF} />);
    expect(screen.getByRole("heading", { name: "Share this venue" })).toBeInTheDocument();
    expect(linkSwitch()).not.toBeChecked();
    expect(screen.getByText("Anyone with the link can see the layout and guest names.")).toBeInTheDocument();
    expect(linkInput()).toBeNull();
    expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "Show notes to viewers" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Generate new link" })).toBeNull();
  });

  it("on: shows the URL, Copy, the notes switch and Generate; Share… only with navigator.share", () => {
    render(<Harness initial={ON} />);
    expect(linkSwitch()).toBeChecked();
    expect(linkInput()).toHaveValue(url(TOKEN));
    expect(linkInput()).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Copy link" })).toBeInTheDocument();
    expect(notesSwitch()).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Generate new link" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Share…" })).toBeNull();
    cleanup();

    Object.defineProperty(navigator, "share", { value: vi.fn(async () => {}), configurable: true });
    render(<Harness initial={ON} />);
    expect(screen.getByRole("button", { name: "Share…" })).toBeInTheDocument();
  });

  it("turning on waits for the server: disabled while pending, link only after success", async () => {
    const pending = deferred<ShareResult>();
    vi.mocked(setSharing).mockReturnValue(pending.promise);
    render(<Harness initial={OFF} />);

    fireEvent.click(linkSwitch());
    expect(setSharing).toHaveBeenCalledWith(ID, true);
    await waitFor(() => expect(linkSwitch()).toHaveAttribute("aria-disabled", "true"));
    expect(linkSwitch()).not.toBeChecked();
    expect(linkInput()).toBeNull();

    await act(async () => pending.resolve(ok(ON)));
    expect(linkSwitch()).toBeChecked();
    expect(linkInput()).toHaveValue(url(TOKEN));
    expect(linkSwitch()).not.toHaveAttribute("aria-disabled", "true");
  });

  it("a failed turn-on shows the error and stays off", async () => {
    vi.mocked(setSharing).mockResolvedValue({ ok: false, reason: "server" });
    render(<Harness initial={OFF} />);
    fireEvent.click(linkSwitch());
    await waitFor(() => expect(toasted(FAILED)).toBe(true));
    expect(linkSwitch()).not.toBeChecked();
    expect(linkInput()).toBeNull();
  });

  it("turning off asks first: Cancel keeps it on, confirm turns it off with a toast", async () => {
    vi.mocked(setSharing).mockResolvedValue(ok({ ...OFF, shareToken: NEW_TOKEN }));
    render(<Harness initial={ON} />);

    fireEvent.click(linkSwitch());
    expect(screen.getByRole("alertdialog", { name: "Turn off the link?" })).toHaveTextContent(
      "People who have the link won't be able to open it. If you turn it on again, you'll get a new link.",
    );
    expect(setSharing).not.toHaveBeenCalled();
    confirmIn("Turn off the link?", "Cancel");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(setSharing).not.toHaveBeenCalled();
    expect(linkSwitch()).toBeChecked();

    fireEvent.click(linkSwitch());
    confirmIn("Turn off the link?", "Turn off");
    await waitFor(() => expect(linkInput()).toBeNull());
    expect(setSharing).toHaveBeenCalledWith(ID, false);
    expect(linkSwitch()).not.toBeChecked();
    expect(toasted("Link turned off")).toBe(true);
  });

  it("Generate new link asks first: Cancel does nothing, confirm shows the new URL", async () => {
    vi.mocked(regenerateLink).mockResolvedValue(ok({ ...ON, shareToken: NEW_TOKEN }));
    render(<Harness initial={ON} />);

    fireEvent.click(screen.getByRole("button", { name: "Generate new link" }));
    expect(screen.getByRole("alertdialog", { name: "Make a new link?" })).toHaveTextContent(
      "The old link will stop working. Anyone who has it will need the new one.",
    );
    confirmIn("Make a new link?", "Cancel");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(regenerateLink).not.toHaveBeenCalled();
    expect(linkInput()).toHaveValue(url(TOKEN));

    fireEvent.click(screen.getByRole("button", { name: "Generate new link" }));
    confirmIn("Make a new link?", "Make new link");
    await waitFor(() => expect(linkInput()).toHaveValue(url(NEW_TOKEN)));
    expect(regenerateLink).toHaveBeenCalledWith(ID);
    expect(toasted("New link ready. Copy it and send it again.")).toBe(true);
  });

  it("Copy writes the URL and toasts; a rejected write selects the link and explains", async () => {
    const writeText = setClipboard(async () => {});
    render(<Harness initial={ON} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(toasted("Link copied")).toBe(true));
    expect(writeText).toHaveBeenCalledWith(url(TOKEN));

    setClipboard(async () => {
      throw new Error("NotAllowedError");
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(toasted("Couldn't copy. Select the link and copy it yourself.")).toBe(true));
    const input = linkInput();
    expect(input?.selectionStart).toBe(0);
    expect(input?.selectionEnd).toBe(url(TOKEN).length);
  });

  it("Copy without a clipboard API shows the fallback", async () => {
    render(<Harness initial={ON} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(toasted("Couldn't copy. Select the link and copy it yourself.")).toBe(true));
  });

  it("Share… passes the title and URL; a closed share sheet stays silent", async () => {
    const share = vi.fn(async () => {
      throw new DOMException("closed", "AbortError");
    });
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    render(<Harness initial={ON} />);
    fireEvent.click(screen.getByRole("button", { name: "Share…" }));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: "Party", url: url(TOKEN) }));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("the notes switch calls setShowNotes with the new value and is disabled while pending", async () => {
    const pending = deferred<ShareResult>();
    vi.mocked(setShowNotes).mockReturnValue(pending.promise);
    render(<Harness initial={ON} />);
    fireEvent.click(notesSwitch());
    expect(setShowNotes).toHaveBeenCalledWith(ID, true);
    await waitFor(() => expect(notesSwitch()).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("button", { name: "Copy link" })).toBeDisabled();

    await act(async () => pending.resolve(ok({ ...ON, showNotes: true })));
    expect(notesSwitch()).toBeChecked();
    expect(notesSwitch()).not.toHaveAttribute("aria-disabled", "true");
  });

  it("shows the unsaved warning only when asked", () => {
    const warning = "Your latest changes aren't saved yet, so viewers won't see them.";
    render(<Harness initial={OFF} unsaved />);
    expect(screen.getByText(warning)).toBeInTheDocument();
    cleanup();
    render(<Harness initial={OFF} />);
    expect(screen.queryByText(warning)).toBeNull();
  });

  it.each([
    ["auth", { ok: false, reason: "auth" } as ShareResult, "You were signed out. Sign in again in a new tab, then try again."],
    ["notFound", { ok: false, reason: "notFound" } as ShareResult, "This venue no longer exists."],
    ["server", { ok: false, reason: "server" } as ShareResult, FAILED],
    ["invalid", { ok: false, reason: "invalid" } as ShareResult, FAILED],
  ])("shows its own message for %s", async (_reason, result, message) => {
    vi.mocked(setSharing).mockResolvedValue(result);
    render(<Harness initial={OFF} />);
    fireEvent.click(linkSwitch());
    await waitFor(() => expect(toasted(message)).toBe(true));
    expect(linkSwitch()).not.toBeChecked();
  });

  it("shows the generic message when the action throws", async () => {
    vi.mocked(setShowNotes).mockRejectedValue(new Error("network"));
    render(<Harness initial={ON} />);
    fireEvent.click(notesSwitch());
    await waitFor(() => expect(toasted(FAILED)).toBe(true));
    expect(notesSwitch()).not.toBeChecked();
    expect(notesSwitch()).not.toHaveAttribute("aria-disabled", "true");
  });
});
