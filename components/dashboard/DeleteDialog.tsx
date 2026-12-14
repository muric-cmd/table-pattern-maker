"use client";

import { Cancel01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useActionState, useState } from "react";
import { toast } from "sonner";
import { deletePattern, type ActionResult } from "@/app/patterns/actions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { PendingIcon } from "./PendingIcon";
import { INITIAL_RESULT, runAction } from "./runAction";

type Props = { id: string; title: string };

export function DeleteDialog({ id, title }: Props) {
  const [open, setOpen] = useState(false);
  const [, formAction, pending] = useActionState(
    async (prev: ActionResult, formData: FormData): Promise<ActionResult> => {
      const result = await runAction(deletePattern, prev, formData);
      if (result.ok) {
        setOpen(false);
        toast.success(t("dashboard.toast.deleted"));
      } else {
        toast.error(t(result.error));
      }
      return result;
    },
    INITIAL_RESULT,
  );

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={<Button variant="outline" className="h-11 flex-1 gap-2 px-4 text-base" />}
      >
        <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} className="size-5" aria-hidden />
        {t("dashboard.delete")}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form action={formAction} className="grid gap-6">
          <input type="hidden" name="id" value={id} />
          <AlertDialogHeader>
            <AlertDialogTitle>{t("dashboard.delete.title")}</AlertDialogTitle>
            <AlertDialogDescription className="text-base wrap-anywhere">
              {t("dashboard.delete.confirm", { title })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending} className="h-12 gap-2 px-5 text-base">
              <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-5" aria-hidden />
              {t("common.cancel")}
            </AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              disabled={pending}
              className="h-12 gap-2 px-5 text-base"
            >
              <PendingIcon pending={pending} icon={Delete02Icon} />
              {pending ? t("dashboard.delete.pending") : t("dashboard.delete")}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
