"use client";

import { Cancel01Icon, Download04Icon, Pdf02Icon, Xls02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { PendingIcon } from "@/components/dashboard/PendingIcon";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { exportGuestList, type ExportFormat } from "@/lib/export/exportFile";
import { t, type MessageKey } from "@/lib/i18n";
import type { PatternDoc } from "@/lib/pattern/schema";

type Props = {
  doc: PatternDoc;
  title: string;
  /** FR-21: the creator passes true, the viewer passes the pattern's `show_notes`. */
  includeNotes: boolean;
};

type Choice = { format: ExportFormat; icon: IconSvgElement; label: MessageKey; hint: MessageKey };

const CHOICES: Choice[] = [
  { format: "pdf", icon: Pdf02Icon, label: "export.pdf", hint: "export.pdfHint" },
  { format: "xlsx", icon: Xls02Icon, label: "export.excel", hint: "export.excelHint" },
];

// Base UI sets these on the popup through classes; inline values win (same as the table sheet).
const BOTTOM_SHEET = {
  "--drawer-inset": "0px",
  "--drawer-content-max-height": "85dvh",
} as CSSProperties;

/** FR-19/FR-20: "Export" opens a sheet to download the guest list as PDF or Excel, built only from `doc`. */
export function ExportButton({ doc, title, includeNotes }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<ExportFormat | null>(null);
  // Guards a second tap that lands before the disabled state renders.
  const busy = useRef(false);

  async function choose(format: ExportFormat) {
    if (busy.current) return;
    busy.current = true;
    setPending(format);
    try {
      await exportGuestList(format, { doc, title, includeNotes });
      setOpen(false);
    } catch {
      toast.error(t("export.failed"));
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
      <DrawerTrigger render={<Button type="button" variant="outline" className="h-11 gap-2 px-4 text-base" />}>
        <HugeiconsIcon icon={Download04Icon} strokeWidth={2} className="size-5" aria-hidden />
        {t("export.button")}
      </DrawerTrigger>
      <DrawerContent style={BOTTOM_SHEET} className="rounded-b-none sm:mx-auto sm:max-w-lg">
        <div className="flex shrink-0 items-start gap-3 px-4 pt-2">
          <div className="min-w-0 flex-1">
            <DrawerTitle className="text-lg font-semibold">{t("export.sheetTitle")}</DrawerTitle>
            <DrawerDescription className="text-sm text-muted-foreground">
              {t("export.sheetDescription")}
            </DrawerDescription>
          </div>
          <DrawerClose render={<Button type="button" variant="outline" className="h-11 gap-1.5 px-4 text-base" />}>
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-5" aria-hidden />
            {t("export.close")}
          </DrawerClose>
        </div>
        <div className="flex flex-col gap-3 overflow-y-auto px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
          {CHOICES.map((choice) => (
            <Button
              key={choice.format}
              type="button"
              variant="outline"
              disabled={pending !== null}
              onClick={() => void choose(choice.format)}
              className="h-auto min-h-14 w-full justify-start gap-3 rounded-2xl px-4 py-2 text-left whitespace-normal"
            >
              <PendingIcon pending={pending === choice.format} icon={choice.icon} />
              <span className="flex min-w-0 flex-col">
                <span className="text-base font-semibold">{t(choice.label)}</span>
                <span className="text-sm font-normal text-muted-foreground">
                  {pending === choice.format ? t("export.preparing") : t(choice.hint)}
                </span>
              </span>
            </Button>
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
