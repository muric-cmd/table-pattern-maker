"use client";

import { PencilEdit02Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { renamePattern } from "@/app/patterns/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { t } from "@/lib/i18n";
import { TitleForm } from "./TitleForm";

type Props = {
  id: string;
  title: string;
  /** Receives the saved (trimmed) title. */
  onRenamed?: (title: string) => void;
  /** `card`: the dashboard's "Rename" button. `header`: the editor's title button (006 D10). */
  variant?: "card" | "header";
};

export function RenameDialog({ id, title, onRenamed, variant = "card" }: Props) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function renamed(newTitle: string) {
    setOpen(false);
    toast.success(t("dashboard.toast.renamed"));
    onRenamed?.(newTitle);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {variant === "card" ? (
        <DialogTrigger
          render={<Button variant="outline" className="h-11 flex-1 gap-2 px-4 text-base" />}
        >
          <HugeiconsIcon icon={PencilEdit02Icon} strokeWidth={2} className="size-5" aria-hidden />
          {t("dashboard.rename")}
        </DialogTrigger>
      ) : (
        <DialogTrigger
          aria-label={t("editor.page.rename", { title })}
          title={title}
          render={
            <Button
              variant="ghost"
              className="h-11 max-w-full min-w-0 shrink justify-start gap-2 px-2 font-heading text-lg font-semibold"
            />
          }
        >
          <span className="truncate">{title}</span>
          <HugeiconsIcon icon={PencilEdit02Icon} strokeWidth={2} className="size-5" aria-hidden />
        </DialogTrigger>
      )}
      <DialogContent showCloseButton={false} initialFocus={inputRef}>
        <DialogHeader>
          <DialogTitle className="text-lg">{t("dashboard.rename.title")}</DialogTitle>
        </DialogHeader>
        <TitleForm
          action={renamePattern}
          initialTitle={title}
          patternId={id}
          submitLabel="dashboard.rename.submit"
          submitIcon={Tick02Icon}
          pendingLabel="dashboard.rename.pending"
          inputRef={inputRef}
          onSuccess={renamed}
        />
      </DialogContent>
    </Dialog>
  );
}
