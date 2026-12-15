import { Alert02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldAction, isFieldError, rejectionKey, type FieldError } from "@/lib/editor/sheetDrafts";
import { t } from "@/lib/i18n";
import { LIMITS } from "@/lib/pattern/schema";
import { SHEET_INPUT, blurOnEnter, type SheetApi } from "./sheetShared";

type TableField = "number" | "name";

type Props = {
  sheet: SheetApi;
  number: string | undefined;
  name: string | undefined;
  /** `undefined` drops the draft (saved or reverted). */
  onDraft: (field: TableField, value: string | undefined) => void;
};

/** D7/D8: Number + Name side by side. A bad number keeps the typed value and shows an inline error. */
export function TableFields({ sheet, number, name, onDraft }: Props) {
  // Lives inside the drawer popup, so it resets every time the sheet opens (D8).
  const [error, setError] = useState<FieldError | null>(null);
  const numberId = useId();
  const nameId = useId();
  const errorId = useId();

  function save(field: TableField, value: string | undefined) {
    if (value === undefined || sheet.isClosing()) return;
    const result = fieldAction(sheet.doc, sheet.table, field, value);
    if (isFieldError(result)) {
      setError(result);
      return;
    }
    if (result) sheet.commit(result, rejectionKey(sheet.doc, result));
    onDraft(field, undefined);
  }

  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1.5 px-4 pt-3">
      <Label htmlFor={numberId} className="text-sm">
        {t("sheet.number")}
      </Label>
      <Label htmlFor={nameId} className="text-sm">
        {t("sheet.name")}
      </Label>
      <Input
        id={numberId}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={number ?? String(sheet.table.number)}
        onChange={(event) => {
          onDraft("number", event.target.value);
          setError(null);
        }}
        onBlur={() => save("number", number)}
        onKeyDown={blurOnEnter}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={SHEET_INPUT}
      />
      <Input
        id={nameId}
        value={name ?? sheet.table.name ?? ""}
        onChange={(event) => onDraft("name", event.target.value)}
        onBlur={() => save("name", name)}
        onKeyDown={blurOnEnter}
        maxLength={LIMITS.tableName}
        autoComplete="off"
        className={SHEET_INPUT}
      />
      {error && (
        <p id={errorId} role="alert" className="col-span-2 flex items-center gap-1.5 text-sm text-destructive">
          <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-4 shrink-0" aria-hidden />
          {t(error.error, error.vars)}
        </p>
      )}
    </div>
  );
}
