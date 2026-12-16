"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { useActionState, useId, useState, type RefObject } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/app/patterns/actions";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t, type MessageKey } from "@/lib/i18n";
import { TITLE_MAX, parseTitle } from "@/lib/pattern/title";
import { PendingIcon } from "./PendingIcon";
import { INITIAL_RESULT, runAction } from "./runAction";

type Props = {
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>;
  initialTitle: string;
  patternId?: string;
  submitLabel: MessageKey;
  submitIcon: IconSvgElement;
  pendingLabel: MessageKey;
  inputRef: RefObject<HTMLInputElement | null>;
  /** Receives the saved (trimmed) title. */
  onSuccess: (title: string) => void;
};

// The name field shared by the create and rename dialogs. Lives inside DialogContent,
// so it remounts (fresh value, no stale error) each time the dialog opens.
export function TitleForm(props: Props) {
  const { action, initialTitle, patternId, submitLabel, submitIcon, pendingLabel, inputRef, onSuccess } =
    props;
  const [title, setTitle] = useState(initialTitle);
  const inputId = useId();
  const errorId = useId();

  const [state, formAction, pending] = useActionState(
    async (prev: ActionResult, formData: FormData): Promise<ActionResult> => {
      const parsed = parseTitle(formData.get("title"));
      if (!parsed.ok) return { ok: false, error: parsed.error, field: "title" };
      formData.set("title", parsed.title);
      const result = await runAction(action, prev, formData);
      if (result.ok) onSuccess(parsed.title);
      else if (!result.field) toast.error(t(result.error));
      return result;
    },
    INITIAL_RESULT,
  );
  const fieldError = !state.ok && state.field === "title" ? state.error : null;

  return (
    <form action={formAction} className="grid gap-6">
      {patternId && <input type="hidden" name="id" value={patternId} />}
      <div className="grid gap-2">
        <Label htmlFor={inputId} className="text-base">
          {t("dashboard.titleLabel")}
        </Label>
        <Input
          ref={inputRef}
          id={inputId}
          name="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          maxLength={TITLE_MAX}
          autoComplete="off"
          disabled={pending}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? errorId : undefined}
          className="h-12 px-4 text-base md:text-base"
        />
        {fieldError && (
          <p id={errorId} role="alert" className="text-sm text-destructive">
            {t(fieldError)}
          </p>
        )}
      </div>
      <DialogFooter>
        <DialogClose
          disabled={pending}
          render={
            <Button type="button" variant="outline" className="h-12 gap-2 px-5 text-base" />
          }
        >
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-5" aria-hidden />
          {t("common.cancel")}
        </DialogClose>
        <Button type="submit" disabled={pending} className="h-12 gap-2 px-5 text-base">
          <PendingIcon pending={pending} icon={submitIcon} />
          {pending ? t(pendingLabel) : t(submitLabel)}
        </Button>
      </DialogFooter>
    </form>
  );
}
