import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutosave, type AutosaveResult, type SaveError } from "./useAutosave";

type Doc = { n: number };
type Call = { doc: Doc; resolve: (result: AutosaveResult) => void; reject: (error: unknown) => void };

const OK: AutosaveResult = { ok: true };
const fail = (reason: SaveError): AutosaveResult => ({ ok: false, reason });
const doc = (n: number): Doc => ({ n });

function setup() {
  const calls: Call[] = [];
  const save = vi.fn(
    (d: Doc) => new Promise<AutosaveResult>((resolve, reject) => calls.push({ doc: d, resolve, reject })),
  );
  const onError = vi.fn();
  const hook = renderHook(({ d }) => useAutosave(d, save, { onError }), { initialProps: { d: doc(0) } });
  return {
    calls,
    save,
    onError,
    status: () => hook.result.current.status,
    edit: (n: number) => hook.rerender({ d: doc(n) }),
    retry: () => act(() => hook.result.current.retry()),
    flush: () => hook.result.current.flush(),
    settle: (i: number, result: AutosaveResult) => act(async () => calls[i].resolve(result)),
  };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function unloadPrevented(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

/** Edits, lets the debounce fire and fails with a reason that goes straight to `error`. */
async function reachError(s: ReturnType<typeof setup>, reason: SaveError = "auth") {
  s.edit(1);
  await wait(1000);
  await s.settle(s.calls.length - 1, fail(reason));
  expect(s.status()).toBe("error");
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useAutosave", () => {
  it("1. never saves the initial doc and starts as saved", async () => {
    const s = setup();
    expect(s.status()).toBe("saved");
    await wait(20_000);
    expect(s.save).not.toHaveBeenCalled();
  });

  it("2. debounces quick edits into one save of the last doc, 1000 ms after the last edit", async () => {
    const s = setup();
    s.edit(1);
    await wait(300);
    s.edit(2);
    await wait(300);
    s.edit(3);
    expect(s.status()).toBe("pending");
    await wait(999);
    expect(s.save).not.toHaveBeenCalled();
    await wait(1);
    expect(s.save).toHaveBeenCalledTimes(1);
    expect(s.calls[0].doc).toEqual(doc(3));
    expect(s.status()).toBe("saving");
    await s.settle(0, OK);
    expect(s.status()).toBe("saved");
  });

  it("3. a change during a save runs exactly one follow-up save with the latest doc", async () => {
    const s = setup();
    s.edit(1);
    await wait(1000);
    s.edit(2);
    await wait(1000);
    s.edit(3);
    await wait(1000);
    expect(s.save).toHaveBeenCalledTimes(1);

    await s.settle(0, OK);
    expect(s.save).toHaveBeenCalledTimes(2);
    expect(s.calls[1].doc).toEqual(doc(3));
    await s.settle(1, OK);
    expect(s.status()).toBe("saved");
    await wait(5000);
    expect(s.save).toHaveBeenCalledTimes(2);
  });

  it("3b. the follow-up waits for its debounce when the save settles first", async () => {
    const s = setup();
    s.edit(1);
    await wait(1000);
    s.edit(2);
    await wait(300);
    await s.settle(0, OK);
    expect(s.status()).toBe("pending");
    await wait(699);
    expect(s.save).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(s.save).toHaveBeenCalledTimes(2);
    expect(s.calls[1].doc).toEqual(doc(2));
  });

  it("4. retries a server failure after 2, 5 and 10 s, then shows error and calls onError once", async () => {
    const s = setup();
    s.edit(1);
    await wait(1000);
    await s.settle(0, fail("server"));
    for (const [i, delay] of [2000, 5000, 10_000].entries()) {
      expect(s.status()).toBe("pending");
      await wait(delay - 1);
      expect(s.save).toHaveBeenCalledTimes(i + 1);
      await wait(1);
      expect(s.save).toHaveBeenCalledTimes(i + 2);
      expect(s.calls[i + 1].doc).toEqual(doc(1));
      expect(s.onError).not.toHaveBeenCalled();
      await s.settle(i + 1, fail("server"));
    }
    expect(s.status()).toBe("error");
    expect(s.onError).toHaveBeenCalledTimes(1);
    expect(s.onError).toHaveBeenCalledWith("server");
    await wait(60_000);
    expect(s.save).toHaveBeenCalledTimes(4);
  });

  it.each<SaveError>(["auth", "invalid", "notFound"])("5. %s goes straight to error without retries", async (reason) => {
    const s = setup();
    await reachError(s, reason);
    expect(s.onError).toHaveBeenCalledExactlyOnceWith(reason);
    await wait(60_000);
    expect(s.save).toHaveBeenCalledTimes(1);
  });

  it("6. a save that never answers counts as a network failure after 15 s; its late result is ignored", async () => {
    const s = setup();
    s.edit(1);
    await wait(1000);
    await wait(14_999);
    expect(s.status()).toBe("saving");
    await wait(1);
    expect(s.status()).toBe("pending");

    await s.settle(0, OK);
    expect(s.status()).toBe("pending");
    await wait(2000);
    expect(s.save).toHaveBeenCalledTimes(2);
    await s.settle(1, OK);
    expect(s.status()).toBe("saved");
  });

  it("6b. a thrown save counts as a network failure and is retried", async () => {
    const s = setup();
    s.edit(1);
    await wait(1000);
    await act(async () => s.calls[0].reject(new TypeError("Failed to fetch")));
    expect(s.status()).toBe("pending");
    await wait(2000);
    expect(s.save).toHaveBeenCalledTimes(2);
  });

  it("7. retry() saves the latest doc; onError fires once per failure streak", async () => {
    const s = setup();
    await reachError(s);
    await s.retry();
    expect(s.save).toHaveBeenCalledTimes(2);
    await s.settle(1, fail("auth"));
    expect(s.onError).toHaveBeenCalledTimes(1);

    await s.retry();
    await s.settle(2, OK);
    expect(s.status()).toBe("saved");

    s.edit(2);
    await wait(1000);
    await s.settle(3, fail("auth"));
    expect(s.onError).toHaveBeenCalledTimes(2);
  });

  it("7b. a new edit in error starts a normal debounced save", async () => {
    const s = setup();
    await reachError(s);
    s.edit(2);
    expect(s.status()).toBe("pending");
    await wait(1000);
    expect(s.save).toHaveBeenCalledTimes(2);
    expect(s.calls[1].doc).toEqual(doc(2));
  });

  it("8. the online event saves from error", async () => {
    const s = setup();
    await reachError(s);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(s.save).toHaveBeenCalledTimes(2);
    await s.settle(1, OK);
    expect(s.status()).toBe("saved");
  });

  it("9. flush() saves at once and resolves true", async () => {
    const s = setup();
    s.edit(1);
    let flushed: Promise<boolean> | undefined;
    act(() => {
      flushed = s.flush();
    });
    expect(s.save).toHaveBeenCalledTimes(1);
    await s.settle(0, OK);
    await expect(flushed).resolves.toBe(true);
    expect(s.status()).toBe("saved");
  });

  it("9b. flush() during a save waits for a follow-up with the latest doc", async () => {
    const s = setup();
    s.edit(1);
    await wait(1000);
    s.edit(2);
    let flushed: Promise<boolean> | undefined;
    act(() => {
      flushed = s.flush();
    });
    await s.settle(0, OK);
    expect(s.save).toHaveBeenCalledTimes(2);
    expect(s.calls[1].doc).toEqual(doc(2));
    await s.settle(1, OK);
    await expect(flushed).resolves.toBe(true);
  });

  it("9c. a failed flush resolves false and goes to error without quiet retries", async () => {
    const s = setup();
    s.edit(1);
    let flushed: Promise<boolean> | undefined;
    act(() => {
      flushed = s.flush();
    });
    await s.settle(0, fail("server"));
    await expect(flushed).resolves.toBe(false);
    expect(s.status()).toBe("error");
    expect(s.onError).toHaveBeenCalledExactlyOnceWith("server");
    await wait(60_000);
    expect(s.save).toHaveBeenCalledTimes(1);
  });

  it("9d. flush() with nothing unsaved resolves true without saving", async () => {
    const s = setup();
    await expect(s.flush()).resolves.toBe(true);
    expect(s.save).not.toHaveBeenCalled();
  });

  it("10. beforeunload is prevented while pending, saving or error, and not when saved", async () => {
    const s = setup();
    expect(unloadPrevented()).toBe(false);
    s.edit(1);
    expect(unloadPrevented()).toBe(true);
    await wait(1000);
    expect(s.status()).toBe("saving");
    expect(unloadPrevented()).toBe(true);
    await s.settle(0, OK);
    expect(unloadPrevented()).toBe(false);
    await reachError(s);
    expect(unloadPrevented()).toBe(true);
  });

  it("11. hiding the tab saves at once", async () => {
    const s = setup();
    s.edit(1);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    visibility.mockRestore();
    expect(s.save).toHaveBeenCalledTimes(1);
    expect(s.calls[0].doc).toEqual(doc(1));
  });
});
