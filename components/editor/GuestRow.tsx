import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState, type FocusEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fieldAction, isFieldError, rejectionKey, type GuestDraft, type GuestPart } from "@/lib/editor/sheetDrafts";
import { t } from "@/lib/i18n";
import { LIMITS, type Guest } from "@/lib/pattern/schema";
import { SHEET_INPUT, blurOnEnter, type SheetApi } from "./sheetShared";

type Props = {
  sheet: SheetApi;
  guest: Guest;
  /** 1-based position in the list. */
  index: number;
  draft: GuestDraft;
  /** `undefined` drops the draft (saved or reverted). */
  onDraft: (part: GuestPart, value: string | undefined) => void;
  onRemoved: () => void;
};

/**
 * D5/D9: an always-editable name, a note under it while the row has focus (or a note exists), and Remove.
 * Only the name/note open the note: focusing Remove merely keeps it open. Opening it on Remove's pointerdown
 * would grow the sheet and move the button away before the click lands.
 */
export function GuestRow({ sheet, guest, index, draft, onDraft, onRemoved }: Props) {
  const [focused, setFocused] = useState(false);
  const showNote = focused || Boolean(guest.note);

  function save(part: GuestPart) {
    const value = draft[part];
    if (value === undefined || sheet.isClosing()) return;
    const result = fieldAction(sheet.doc, sheet.table, { guestId: guest.id, part }, value);
    if (isFieldError(result)) toast.error(t(result.error, result.vars));
    else if (result) sheet.commit(result, rejectionKey(sheet.doc, result));
    onDraft(part, undefined);
  }

  function remove() {
    if (sheet.commit({ type: "removeGuest", tableId: sheet.table.id, guestId: guest.id }, "sheet.saveFailed")) {
      onRemoved();
    }
  }

  function leaveRow(event: FocusEvent<HTMLLIElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  }

  return (
    <li
      data-guest-id={guest.id}
      onBlur={leaveRow}
      className="grid grid-cols-[1.75rem_1fr_auto] items-center gap-x-2 gap-y-1.5 py-1.5"
    >
      <span aria-hidden className="text-right text-base text-muted-foreground tabular-nums">
        {index}.
      </span>
      <Input
        value={draft.name ?? guest.name}
        onChange={(event) => onDraft("name", event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => save("name")}
        onKeyDown={blurOnEnter}
        maxLength={LIMITS.guestName}
        autoComplete="off"
        autoCapitalize="words"
        aria-label={t("sheet.guestName", { i: index })}
        className={SHEET_INPUT}
      />
      {showNote && (
        <Input
          value={draft.note ?? guest.note ?? ""}
          onChange={(event) => onDraft("note", event.target.value)}
          onBlur={() => save("note")}
          onKeyDown={blurOnEnter}
          maxLength={LIMITS.note}
          autoComplete="off"
          placeholder={t("sheet.notePlaceholder")}
          aria-label={t("sheet.guestNote", { i: index })}
          className={`${SHEET_INPUT} col-start-2 row-start-2`}
        />
      )}
      <Button
        type="button"
        variant="ghost"
        onClick={remove}
        className="col-start-3 row-start-1 h-11 gap-1.5 px-3 text-sm text-destructive hover:text-destructive"
      >
        <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} className="size-5" aria-hidden />
        {t("sheet.remove")}
      </Button>
    </li>
  );
}
