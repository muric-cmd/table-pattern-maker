"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState, type CSSProperties } from "react";
import { useShortLandscape } from "@/components/editor/useShortLandscape";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { t } from "@/lib/i18n";
import type { Table } from "@/lib/pattern/schema";

type Props = { table: Table | null; onClose: () => void };

// Same sizing as the creator's table sheet; Base UI sets these through classes, inline values win.
const BOTTOM_SHEET = {
  "--drawer-inset": "0px",
  "--drawer-content-max-height": "85dvh",
} as CSSProperties;
const SIDE_PANEL = {
  "--drawer-inset": "0px",
  "--drawer-content-width": "min(420px, 60vw)",
  "--drawer-content-height": "auto",
} as CSSProperties;

function titleOf(table: Table): string {
  return table.name
    ? t("viewer.tableNamed", { n: table.number, name: table.name })
    : t("viewer.table", { n: table.number });
}

function countOf(table: Table): string {
  const n = table.guests.length;
  if (n === 0) return t("viewer.guests.none");
  return n === 1 ? t("viewer.guests.one") : t("viewer.guests.many", { n });
}

/** FR-18: a viewer's read-only list of who sits at one table. Notes show only if the data has them (FR-17). */
export function TableGuestsSheet({ table, onClose }: Props) {
  const shortLandscape = useShortLandscape();
  // The last table seen, so the content stays drawn while the sheet slides out.
  const [lastTable, setLastTable] = useState(table);
  if (table && table !== lastTable) setLastTable(table);
  const shown = table ?? lastTable;

  return (
    <Drawer
      open={table !== null}
      onOpenChange={(open) => !open && onClose()}
      swipeDirection={shortLandscape ? "right" : "down"}
      showSwipeHandle={!shortLandscape}
    >
      <DrawerContent
        style={shortLandscape ? SIDE_PANEL : BOTTOM_SHEET}
        className={shortLandscape ? "rounded-r-none" : "rounded-b-none sm:mx-auto sm:max-w-lg"}
      >
        {shown && (
          <>
            <div className="flex shrink-0 items-center gap-3 px-4 pt-2">
              <DrawerTitle className="min-w-0 flex-1 truncate text-lg font-semibold">{titleOf(shown)}</DrawerTitle>
              <DrawerClose render={<Button type="button" variant="outline" className="h-11 gap-1.5 px-4 text-base" />}>
                <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-5" aria-hidden />
                {t("viewer.close")}
              </DrawerClose>
            </div>
            {shown.guests.length > 0 && (
              <ol className="mt-3 min-h-0 flex-1 list-decimal overflow-y-auto overscroll-contain border-t py-2 pr-4 pl-10 text-base">
                {shown.guests.map((guest) => (
                  <li key={guest.id} className="py-1.5 wrap-anywhere">
                    <span>{guest.name}</span>
                    {guest.note && <span className="block text-sm text-muted-foreground">{guest.note}</span>}
                  </li>
                ))}
              </ol>
            )}
            <p className="shrink-0 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] text-sm text-muted-foreground">
              {countOf(shown)}
            </p>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
