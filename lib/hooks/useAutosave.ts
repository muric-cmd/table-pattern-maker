import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export type AutosaveStatus = "saved" | "pending" | "saving" | "error";
export type SaveError = "auth" | "invalid" | "notFound" | "server" | "network";
export type AutosaveResult = { ok: true } | { ok: false; reason: SaveError };

export type AutosaveOptions = {
  /** Called once when a failure streak enters `error`; again only after a save has succeeded. */
  onError?: (reason: SaveError) => void;
  delay?: number;
  retryDelays?: readonly number[];
  timeout?: number;
};

type Callbacks<D> = { save: (doc: D) => Promise<AutosaveResult>; onError?: (reason: SaveError) => void };
type Timings = { delay: number; retryDelays: readonly number[]; timeout: number };

const DEFAULTS: Timings = { delay: 1000, retryDelays: [2000, 5000, 10_000], timeout: 15_000 };
/** Retrying can't fix these, so they go straight to `error`. */
const PERMANENT: readonly SaveError[] = ["auth", "invalid", "notFound"];
const NETWORK: AutosaveResult = { ok: false, reason: "network" };

/** Sends `save` with a timeout; a throw or a timeout counts as a network failure. A late result is ignored. */
function withTimeout(promise: Promise<AutosaveResult>, ms: number): Promise<AutosaveResult> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(NETWORK), ms);
    promise.then(resolve, () => resolve(NETWORK)).finally(() => clearTimeout(timer));
  });
}

/**
 * The autosave state machine, outside React: debounce, one save in flight, quiet retries, flush.
 * Change detection is by reference: every new doc is worth saving (the editor never commits no-ops).
 */
class Autosaver<D> {
  private status: AutosaveStatus = "saved";
  private readonly listeners = new Set<() => void>();
  private latest: D;
  private saved: D;
  private inFlight = false;
  private followUp = false;
  private flushing = false;
  private flushWaiters: ((ok: boolean) => void)[] = [];
  private debounceTimer: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryIndex = 0;
  private notified = false;
  private active = false;
  private callbacks: Callbacks<D>;

  constructor(
    initial: D,
    callbacks: Callbacks<D>,
    private readonly timings: Timings,
  ) {
    this.latest = initial;
    this.saved = initial;
    this.callbacks = callbacks;
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getStatus = () => this.status;

  setCallbacks(callbacks: Callbacks<D>) {
    this.callbacks = callbacks;
  }

  start() {
    this.active = true;
  }

  stop() {
    this.active = false;
    this.clearTimers();
  }

  change(doc: D) {
    if (doc === this.latest) return;
    this.latest = doc;
    if (this.retryTimer !== undefined) return; // the scheduled retry sends the latest doc
    if (this.status === "error") this.retryIndex = 0;
    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => this.send(), this.timings.delay);
    if (!this.inFlight) this.setStatus("pending");
  }

  readonly retry = () => {
    this.clearTimers();
    this.retryIndex = 0;
    this.send();
  };

  /** Recovers from `error` or a quiet retry wait at once (the browser came back online). */
  reconnect() {
    if (this.status === "error" || this.retryTimer !== undefined) this.retry();
  }

  readonly flush = (): Promise<boolean> => {
    if (!this.isDirty() && !this.inFlight) return Promise.resolve(true);
    return new Promise((resolve) => {
      this.flushWaiters.push(resolve);
      this.flushing = true;
      this.clearTimers();
      this.send();
    });
  };

  private isDirty() {
    return this.latest !== this.saved;
  }

  private setStatus(status: AutosaveStatus) {
    if (status === this.status) return;
    this.status = status;
    for (const listener of this.listeners) listener();
  }

  private clearTimers() {
    clearTimeout(this.debounceTimer);
    clearTimeout(this.retryTimer);
    this.debounceTimer = undefined;
    this.retryTimer = undefined;
  }

  private send() {
    this.debounceTimer = undefined;
    this.retryTimer = undefined;
    if (this.inFlight) {
      this.followUp = true;
      return;
    }
    if (!this.isDirty()) return;
    const doc = this.latest;
    this.inFlight = true;
    this.followUp = false;
    this.setStatus("saving");
    void withTimeout(this.callbacks.save(doc), this.timings.timeout).then((result) => {
      this.inFlight = false;
      if (!this.active) return;
      if (result.ok) this.succeeded(doc);
      else this.failed(result.reason);
    });
  }

  private succeeded(doc: D) {
    this.saved = doc;
    this.retryIndex = 0;
    this.notified = false;
    if (!this.isDirty()) {
      this.followUp = false;
      this.setStatus("saved");
      this.resolveFlush(true);
    } else if (this.followUp || this.flushing) {
      this.send();
    } else {
      this.setStatus("pending");
    }
  }

  private failed(reason: SaveError) {
    this.followUp = false;
    const canRetry = !this.flushing && !PERMANENT.includes(reason) && this.retryIndex < this.timings.retryDelays.length;
    if (canRetry) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = undefined;
      this.retryTimer = setTimeout(() => this.send(), this.timings.retryDelays[this.retryIndex]);
      this.retryIndex += 1;
      this.setStatus("pending");
      return;
    }
    this.clearTimers();
    this.setStatus("error");
    if (!this.notified) {
      this.notified = true;
      this.callbacks.onError?.(reason);
    }
    this.resolveFlush(false);
  }

  private resolveFlush(ok: boolean) {
    this.flushing = false;
    for (const resolve of this.flushWaiters.splice(0)) resolve(ok);
  }
}

function useEvent(target: "window" | "document", type: string, handler: (event: Event) => void, on = true) {
  useEffect(() => {
    if (!on) return;
    const node = target === "window" ? window : document;
    node.addEventListener(type, handler);
    return () => node.removeEventListener(type, handler);
  }, [target, type, handler, on]);
}

/**
 * FR-15: saves `doc` `delay` ms after the last change, one save at a time, with quiet retries.
 * UI-agnostic: the caller maps `onError(reason)` to a message.
 */
export function useAutosave<D>(
  doc: D,
  save: (doc: D) => Promise<AutosaveResult>,
  options: AutosaveOptions = {},
) {
  const { onError, delay, retryDelays, timeout } = options;
  const [saver] = useState(
    () =>
      new Autosaver(doc, { save, onError }, {
        delay: delay ?? DEFAULTS.delay,
        retryDelays: retryDelays ?? DEFAULTS.retryDelays,
        timeout: timeout ?? DEFAULTS.timeout,
      }),
  );
  const status = useSyncExternalStore(saver.subscribe, saver.getStatus, saver.getStatus);

  useEffect(() => {
    saver.setCallbacks({ save, onError });
  }, [saver, save, onError]);

  useEffect(() => {
    saver.start();
    return () => saver.stop();
  }, [saver]);

  useEffect(() => {
    saver.change(doc);
  }, [saver, doc]);

  const reconnect = useCallback(() => saver.reconnect(), [saver]);
  const flushWhenHidden = useCallback(() => {
    if (document.visibilityState === "hidden") void saver.flush();
  }, [saver]);
  const warnBeforeLeaving = useCallback((event: Event) => event.preventDefault(), []);

  useEvent("window", "online", reconnect);
  useEvent("document", "visibilitychange", flushWhenHidden);
  useEvent("window", "beforeunload", warnBeforeLeaving, status !== "saved");

  return { status, retry: saver.retry, flush: saver.flush };
}
