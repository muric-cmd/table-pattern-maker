"use client";

import { Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerVirtualKeyboardProvider,
} from "@/components/ui/drawer";
import {
  EMPTY_DRAFTS,
  dropDraft,
  flushActions,
  readDraft,
  rejectionKey,
  setDraft,
  type Drafts,
  type Field,
} from "@/lib/editor/sheetDrafts";
import { t } from "@/lib/i18n";
import { canAddGuest } from "@/lib/pattern/guards";
import type { PatternDoc, Table } from "@/lib/pattern/schema";
import { AddGuestRow } from "./AddGuestRow";
import { GuestRow } from "./GuestRow";
import type { SheetApi } from "./sheetShared";
import { TableFields } from "./TableFields";
import type { Commit, CommitMany } from "./useCommit";
import { useShortLandscape } from "./useShortLandscape";

type Props = {
  doc: PatternDoc;
  /** The table from `doc`, read on every render. null once it is gone (the sheet then closes without saving). */
  table: Table | null;
  open: boolean;
  onClose: () => void;
  commit: Commit;
  commitMany: CommitMany;
};

// Base UI sets these on the popup through classes; inline values win.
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
  const vars = { number: table.number, name: table.name ?? "" };
  return table.name ? t("sheet.titleNamed", vars) : t("sheet.title", vars);
}

function countOf(table: Table): string {
  const n = table.guests.length;
  if (n === 0) return t("sheet.noGuests");
  return n === 1 ? t("sheet.guestCountOne") : t("sheet.guestCount", { n });
}

/**
 * Whether the sheet is closing, readable from stale closures: a blur that fires while the sheet closes
 * must not save, because the close flush already owns the drafts (and may not have re-rendered yet).
 */
function useClosingFlag(open: boolean): { isClosing: () => boolean; markClosing: () => void } {
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  const isClosing = useCallback(() => !openRef.current, []);
  const markClosing = useCallback(() => {
    openRef.current = false;
  }, []);
  return useMemo(() => ({ isClosing, markClosing }), [isClosing, markClosing]);
}

/** FR-13/FR-14: the creator's sheet for one table. Every change goes through `commit`/`commitMany`. */
export function TableSheet({ doc, table, open, onClose, commit, commitMany }: Props) {
  const shortLandscape = useShortLandscape();
  const [drafts, setDrafts] = useState<Drafts>(EMPTY_DRAFTS);
  const [wasOpen, setWasOpen] = useState(open);
  // The last table seen, so the content stays drawn while the sheet slides out after its table is gone.
  const [lastTable, setLastTable] = useState(table);
  const { isClosing, markClosing } = useClosingFlag(open);
  const addRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const scrollToEnd = useRef(false);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDrafts(EMPTY_DRAFTS);
  }
  if (table && table !== lastTable) setLastTable(table);
  const shown = table ?? lastTable;

  const guestCount = shown?.guests.length ?? 0;
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!scrollToEnd.current || !list) return;
    scrollToEnd.current = false;
    list.scrollTop = list.scrollHeight;
  }, [guestCount]);

  /** D11: every way of closing saves the valid drafts in one onChange, then drops the rest. */
  function handleOpenChange(next: boolean) {
    if (next || isClosing()) return;
    markClosing();
    if (table) commitMany(flushActions(doc, table, drafts), (action, at) => rejectionKey(at, action));
    setDrafts(EMPTY_DRAFTS);
    onClose();
  }

  function onDraft(field: Field, value: string | undefined) {
    setDrafts((d) => (value === undefined ? dropDraft(d, field) : setDraft(d, field, value)));
  }

  function handleRemoved(guestId: string) {
    if (!shown) return;
    const index = shown.guests.findIndex((g) => g.id === guestId);
    const nextGuest = shown.guests[index + 1];
    setDrafts((d) => dropDraft(dropDraft(d, { guestId, part: "name" }), { guestId, part: "note" }));
    const nextInput = nextGuest && listRef.current?.querySelector<HTMLInputElement>(`[data-guest-id="${nextGuest.id}"] input`);
    (nextInput ?? addRef.current)?.focus();
  }

  const sheet: SheetApi | null = shown && { doc, table: shown, commit, isClosing };
  const full = shown ? !canAddGuest(doc, shown.id) : false;

  return (
    <Drawer
      open={open && table !== null}
      onOpenChange={handleOpenChange}
      swipeDirection={shortLandscape ? "right" : "down"}
      showSwipeHandle={!shortLandscape}
    >
      <DrawerVirtualKeyboardProvider>
        <DrawerContent
          initialFocus={() => (shown?.guests.length ? doneRef.current : addRef.current)}
          style={shortLandscape ? SIDE_PANEL : BOTTOM_SHEET}
          className={shortLandscape ? "rounded-r-none" : "rounded-b-none sm:mx-auto sm:max-w-lg"}
        >
          {shown && sheet && (
            <>
              <div className="flex shrink-0 items-center gap-3 px-4 pt-2">
                <div className="min-w-0 flex-1">
                  <DrawerTitle className="truncate text-lg font-semibold">{titleOf(shown)}</DrawerTitle>
                  <DrawerDescription className="sr-only">{t("sheet.description")}</DrawerDescription>
                  <p className="text-sm text-muted-foreground">{countOf(shown)}</p>
                </div>
                <DrawerClose
                  ref={doneRef}
                  render={<Button type="button" variant="outline" className="h-11 gap-1.5 px-4 text-base" />}
                >
                  <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} className="size-5" aria-hidden />
                  {t("editor.done")}
                </DrawerClose>
              </div>
              <TableFields
                sheet={sheet}
                number={drafts.number}
                name={drafts.name}
                onDraft={(field, value) => onDraft(field, value)}
              />
              <div
                ref={listRef}
                className="mt-3 min-h-16 flex-1 touch-auto overflow-y-auto overscroll-contain border-t px-4 py-1"
              >
                {shown.guests.length === 0 ? (
                  <p className="py-3 text-base text-muted-foreground">{t("sheet.empty")}</p>
                ) : (
                  <ol>
                    {shown.guests.map((guest, i) => (
                      <GuestRow
                        key={guest.id}
                        sheet={sheet}
                        guest={guest}
                        index={i + 1}
                        draft={drafts.guests[guest.id] ?? {}}
                        onDraft={(part, value) => onDraft({ guestId: guest.id, part }, value)}
                        onRemoved={() => handleRemoved(guest.id)}
                      />
                    ))}
                  </ol>
                )}
              </div>
              {/* Base UI's sticky-footer pattern: the slot reserves the add row's height and, while the row has
                  focus, grows by the keyboard inset; the row switches to fixed so it sits right above the keyboard. */}
              <div
                className={`relative shrink-0 min-h-(--footer-h) transition-[min-height] duration-[260ms] focus-within:min-h-[calc(var(--footer-h)+var(--drawer-keyboard-inset,0px))] motion-reduce:transition-none ${
                  full
                    ? "[--footer-h:calc(6rem+env(safe-area-inset-bottom,0px))]"
                    : "[--footer-h:calc(4.25rem+env(safe-area-inset-bottom,0px))]"
                }`}
              >
                <div className="absolute inset-x-0 bottom-0 z-1 border-t bg-popover px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] transition-[padding] duration-[260ms] focus-within:fixed focus-within:z-3 focus-within:transform-[translate3d(0,0,0)] focus-within:pb-[calc(0.75rem+env(safe-area-inset-bottom,0px)+var(--drawer-keyboard-inset,0px))] motion-reduce:transition-none">
                  <AddGuestRow
                    sheet={sheet}
                    value={readDraft(drafts, "newGuest")}
                    onValue={(value) => onDraft("newGuest", value)}
                    inputRef={addRef}
                    onAdded={() => {
                      scrollToEnd.current = true;
                    }}
                  />
                </div>
              </div>
            </>
          )}
        </DrawerContent>
      </DrawerVirtualKeyboardProvider>
    </Drawer>
  );
}
