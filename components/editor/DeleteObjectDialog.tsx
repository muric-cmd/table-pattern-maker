import { Cancel01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRef } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import type { PatternObject } from "@/lib/pattern/schema";
import { deleteMessage } from "./deleteMessage";

type Props = {
  /** The object to delete; the dialog is open while this is set. */
  obj: PatternObject | null;
  onCancel: () => void;
  onConfirm: (obj: PatternObject) => void;
};

/** D11: object-specific confirm. Cancel has the default focus; Delete uses the destructive style. */
export function DeleteObjectDialog({ obj, onCancel, onConfirm }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const message = obj ? deleteMessage(obj) : null;

  return (
    <AlertDialog open={obj !== null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent initialFocus={cancelRef}>
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">{message?.title}</AlertDialogTitle>
          {message?.description && (
            <AlertDialogDescription className="text-base">{message.description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} className="h-12 gap-2 px-5 text-base">
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-5" aria-hidden />
            {t("common.cancel")}
          </AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            onClick={() => obj && onConfirm(obj)}
            className="h-12 gap-2 px-5 text-base"
          >
            <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} className="size-5" aria-hidden />
            {t("editor.delete")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
