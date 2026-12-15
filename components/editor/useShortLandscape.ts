import { useSyncExternalStore } from "react";

/** The 004 D5 query: a phone held sideways. The editor bar becomes a left rail; the table sheet a right side panel. */
export const SHORT_LANDSCAPE_QUERY = "(orientation: landscape) and (max-height: 500px)";

function query(): MediaQueryList | null {
  return typeof window.matchMedia === "function" ? window.matchMedia(SHORT_LANDSCAPE_QUERY) : null;
}

function subscribe(onChange: () => void): () => void {
  const list = query();
  list?.addEventListener("change", onChange);
  return () => list?.removeEventListener("change", onChange);
}

export function useShortLandscape(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => query()?.matches ?? false,
    () => false,
  );
}
