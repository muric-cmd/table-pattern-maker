import { useEffect, useState, type RefObject } from "react";
import type { Size } from "@/lib/editor/view";

const ZERO: Size = { width: 0, height: 0 };

/** The element's content size, kept up to date with a ResizeObserver ({0,0} where there is none, e.g. jsdom). */
export function useStageSize(ref: RefObject<HTMLElement | null>): Size {
  const [size, setSize] = useState<Size>(ZERO);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return size;
}
