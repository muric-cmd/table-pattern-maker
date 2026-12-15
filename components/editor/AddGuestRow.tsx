import { UserAdd01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { FormEvent, RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fieldAction, isFieldError, rejectionKey } from "@/lib/editor/sheetDrafts";
import { t } from "@/lib/i18n";
import { canAddGuest } from "@/lib/pattern/guards";
import { LIMITS } from "@/lib/pattern/schema";
import { SHEET_INPUT, type SheetApi } from "./sheetShared";

type Props = {
  sheet: SheetApi;
  value: string | undefined;
  /** `undefined` drops the draft (added). */
  onValue: (value: string | undefined) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  onAdded: () => void;
};

/** D2/D3: one name field + Add, pinned at the bottom. Focus stays in the field so the next name can follow. */
export function AddGuestRow({ sheet, value, onValue, inputRef, onAdded }: Props) {
  const full = !canAddGuest(sheet.doc, sheet.table.id);

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = fieldAction(sheet.doc, sheet.table, "newGuest", value ?? "");
    if (!result || isFieldError(result)) return;
    if (!sheet.commit(result, rejectionKey(sheet.doc, result))) return;
    onValue(undefined);
    inputRef.current?.focus();
    onAdded();
  }

  return (
    <form onSubmit={submit} className="grid gap-1.5">
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          value={value ?? ""}
          onChange={(event) => onValue(event.target.value)}
          disabled={full}
          maxLength={LIMITS.guestName}
          placeholder={t("sheet.addPlaceholder")}
          aria-label={t("sheet.addPlaceholder")}
          enterKeyHint="enter"
          autoComplete="off"
          autoCapitalize="words"
          className={SHEET_INPUT}
        />
        <Button
          type="submit"
          disabled={full}
          // Keeps the focus (and the phone keyboard) in the name field.
          onPointerDown={(event) => event.preventDefault()}
          className="h-11 gap-1.5 px-4 text-base"
        >
          <HugeiconsIcon icon={UserAdd01Icon} strokeWidth={2} className="size-5" aria-hidden />
          {t("sheet.add")}
        </Button>
      </div>
      {full && <p className="text-sm text-muted-foreground">{t("sheet.maxGuests")}</p>}
    </form>
  );
}
