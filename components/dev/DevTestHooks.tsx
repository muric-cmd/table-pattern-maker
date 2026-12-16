"use client";

import { useEffect } from "react";
import type { PatternDoc } from "@/lib/pattern/schema";

declare global {
  interface Window {
    __konva?: unknown;
  }
}

const ENABLED = process.env.NODE_ENV !== "production";

/**
 * E2E hooks (004 D12, 006 D12): the Konva namespace on `window.__konva` and the doc JSON in a hidden
 * `<pre data-testid="doc-json">`. Renders and sets nothing in a production build.
 */
export function DevTestHooks({ doc }: { doc: PatternDoc }) {
  useEffect(() => {
    if (!ENABLED) return;
    void import("konva").then((m) => {
      window.__konva = m.default;
    });
  }, []);

  if (!ENABLED) return null;
  return (
    <pre data-testid="doc-json" hidden>
      {JSON.stringify(doc)}
    </pre>
  );
}
