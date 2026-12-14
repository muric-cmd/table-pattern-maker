"use client";

import { Suspense, use } from "react";
import { browser } from "react-dom";
import { editedLabel } from "@/lib/dashboard/editedLabel";

type Props = { iso: string };

// The label depends on the viewer's clock and timezone, so it renders only in the browser.
// The server (and the first paint) gets a fixed-height empty line instead, so nothing jumps.
export function EditedTime({ iso }: Props) {
  return (
    <Suspense fallback={<span className="block h-5" aria-hidden />}>
      <BrowserEditedTime iso={iso} />
    </Suspense>
  );
}

function BrowserEditedTime({ iso }: Props) {
  use(browser());
  return (
    <time dateTime={iso} className="block h-5 text-sm text-muted-foreground">
      {editedLabel(new Date(iso), new Date())}
    </time>
  );
}
