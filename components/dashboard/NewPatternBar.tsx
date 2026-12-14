"use client";

import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRef, useState } from "react";
import { createPattern } from "@/app/patterns/actions";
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

// Sticky on every screen size (D3). The page reserves bottom padding for it.
export function NewPatternBar() {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      data-slot="new-pattern-bar"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur"
    >
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          render={
            <Button className="mx-auto flex h-12 w-full max-w-md gap-2 text-base" />
          }
        >
          <HugeiconsIcon icon={Add01Icon} strokeWidth={2} className="size-5" aria-hidden />
          {t("dashboard.new")}
        </DialogTrigger>
        <DialogContent showCloseButton={false} initialFocus={inputRef}>
          <DialogHeader>
            <DialogTitle className="text-lg">{t("dashboard.create.title")}</DialogTitle>
          </DialogHeader>
          <TitleForm
            action={createPattern}
            initialTitle={t("dashboard.defaultTitle")}
            submitLabel="dashboard.create.submit"
            submitIcon={Add01Icon}
            pendingLabel="dashboard.create.pending"
            inputRef={inputRef}
            onSuccess={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
