import { Cancel01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";
import type { Action } from "@/lib/pattern/ops";
import { LIMITS, type Area } from "@/lib/pattern/schema";

type Props = {
  area: Area | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Commits the action; false means the reducer rejected it (the caller shows the toast). */
  onSave: (action: Action) => boolean;
};

/** D6: label + NO SPACE, saved as one `updateArea`. */
export function AreaDialog({ area, open, onOpenChange, onSave }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Dialog open={open && area !== null} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} initialFocus={inputRef}>
        <DialogHeader>
          <DialogTitle className="text-lg">{t("editor.area.title")}</DialogTitle>
        </DialogHeader>
        {area && (
          <AreaForm area={area} inputRef={inputRef} onSave={onSave} onSaved={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

type FormProps = {
  area: Area;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onSave: (action: Action) => boolean;
  onSaved: () => void;
};

// Lives inside DialogContent, so it remounts with fresh values each time the dialog opens.
function AreaForm({ area, inputRef, onSave, onSaved }: FormProps) {
  const [label, setLabel] = useState(area.label);
  const [noSpace, setNoSpace] = useState(area.noSpace);
  const [blank, setBlank] = useState(false);
  const inputId = useId();
  const errorId = useId();
  const checkboxLabelId = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = label.trim();
    if (trimmed === "") {
      setBlank(true);
      return;
    }
    if (trimmed === area.label && noSpace === area.noSpace) {
      onSaved();
      return;
    }
    if (onSave({ type: "updateArea", id: area.id, label: trimmed, noSpace })) onSaved();
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      <div className="grid gap-2">
        <Label htmlFor={inputId} className="text-base">
          {t("editor.area.label")}
        </Label>
        <Input
          ref={inputRef}
          id={inputId}
          value={label}
          onChange={(event) => {
            setLabel(event.target.value);
            setBlank(false);
          }}
          maxLength={LIMITS.label}
          autoComplete="off"
          aria-invalid={blank ? true : undefined}
          aria-describedby={blank ? errorId : undefined}
          className="h-12 px-4 text-base md:text-base"
        />
        {blank && (
          <p id={errorId} role="alert" className="text-sm text-destructive">
            {t("editor.area.labelRequired")}
          </p>
        )}
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
        <Checkbox
          checked={noSpace}
          onCheckedChange={(checked) => setNoSpace(checked)}
          aria-labelledby={checkboxLabelId}
          className="size-6"
        />
        <span id={checkboxLabelId}>{t("editor.area.noSpace")}</span>
      </label>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" className="h-12 gap-2 px-5 text-base" />}>
          <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-5" aria-hidden />
          {t("common.cancel")}
        </DialogClose>
        <Button type="submit" className="h-12 gap-2 px-5 text-base">
          <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} className="size-5" aria-hidden />
          {t("common.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
